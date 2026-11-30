const { onDocumentCreated, onDocumentUpdated } = require("firebase-functions/v2/firestore");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();

const RUBRIQUES = {
  devoirs: { titre: "Nouveau devoir", page: "devoirs" },
  examens: { titre: "Nouvel examen", page: "examens" },
  cours: { titre: "Nouveau cours", page: "cours" },
  notes_cours: { titre: "Nouvelle leçon / note de cours", page: "notes_cours" },
  documents: { titre: "Nouveau document", page: "documents" },
  videos: { titre: "Nouvelle vidéo", page: "videos" },
  annonces: { titre: "Nouvelle annonce officielle", page: "annonces" },
  horaires_cours: { titre: "Horaire des cours", page: "horaire_cours" },
  horaires_examens: { titre: "Horaire des examens", page: "horaire_examens" },
  resultats: { titre: "Nouveau résultat publié", page: "resultats" },
  bulletins: { titre: "Bulletin scolaire publié", page: "bulletin" }
};

async function envoyerPushUtilisateurs(uids, payload) {
  const uniqueUids = [...new Set(uids.filter(Boolean))];
  if (uniqueUids.length === 0) return;

  for (const uid of uniqueUids) {
    // 1. Enregistrement dans Firestore (anti-doublon par ID déterministe)
    const notifId = `${payload.type}_${payload.contentId}`;
    await db.collection("notifications").doc(uid).collection("items").doc(notifId).set({
      recipientUid: uid,
      senderUid: payload.senderUid || "",
      title: payload.title,
      message: payload.message,
      contentId: payload.contentId,
      type: payload.type,
      page: payload.page,
      lu: false,
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    // 2. Récupération des tokens FCM de ce destinataire
    const tokensSnap = await db.collection("users").doc(uid).collection("fcm_tokens").get();
    if (tokensSnap.empty) continue;

    const tokens = tokensSnap.docs.map((d) => d.id);
    const response = await admin.messaging().sendEachForMulticast({
      tokens,
      notification: {
        title: payload.title,
        body: payload.message
      },
      data: {
        title: payload.title,
        message: payload.message,
        contentId: String(payload.contentId),
        type: String(payload.type),
        page: String(payload.page),
        notificationId: notifId
      },
      android: {
        priority: "high",
        notification: {
          channelId: "cflp_notifications",
          priority: "high",
          defaultSound: true
        }
      },
      webpush: {
        headers: { Urgency: "high" },
        notification: {
          title: payload.title,
          body: payload.message,
          icon: "./icon-192.png",
          badge: "./icon-192.png",
          tag: notifId
        }
      }
    });

    // 3. Nettoyage des tokens expirés ou invalides
    response.responses.forEach((res, idx) => {
      if (!res.success) {
        const code = res.error?.code || "";
        if (
          code === "messaging/registration-token-not-registered" ||
          code === "messaging/invalid-registration-token"
        ) {
          db.collection("users").doc(uid).collection("fcm_tokens").doc(tokens[idx]).delete().catch(() => {});
        }
      }
    });
  }
}

async function determinerDestinataires(collectionName, data) {
  const senderUid = data.professeurUid || data.createdBy || data.auteurUid || "";
  const destinataires = [];

  if (data.etudiantId) {
    if (data.etudiantId !== senderUid) destinataires.push(data.etudiantId);
    return destinataires;
  }

  if (collectionName === "annonces") {
    const cible = String(data.cible || "tous").toLowerCase();
    const usersSnap = await db.collection("users").where("status", "==", "accepted").get();
    usersSnap.forEach((docSnap) => {
      if (docSnap.id === senderUid) return;
      const role = String(docSnap.data().role || "").toLowerCase();
      if (cible === "tous") destinataires.push(docSnap.id);
      else if (cible === "professeurs" && role === "professeur") destinataires.push(docSnap.id);
      else if (cible.includes("eleve") && ["eleve", "etudiant"].includes(role)) destinataires.push(docSnap.id);
    });
    return destinataires;
  }

  const classeId = data.classeId || data.classe || "";
  if (classeId) {
    // Élèves de la classe concernée
    const elevesSnap = await db
      .collection("users")
      .where("classeId", "==", classeId)
      .where("status", "==", "accepted")
      .get();

    elevesSnap.forEach((docSnap) => {
      const role = String(docSnap.data().role || "").toLowerCase();
      if (["eleve", "etudiant"].includes(role) && docSnap.id !== senderUid) {
        destinataires.push(docSnap.id);
      }
    });
  }

  // Si un administrateur publie un contenu ou horaire lié à un professeur
  if (data.professeurUid && data.professeurUid !== senderUid) {
    destinataires.push(data.professeurUid);
  } else if (["horaires_cours", "horaires_examens"].includes(collectionName) && classeId) {
    const affSnap = await db.collection("affectations").where("classeId", "==", classeId).get();
    affSnap.forEach((docSnap) => {
      const pUid = docSnap.data().professeurUid;
      if (pUid && pUid !== senderUid) destinataires.push(pUid);
    });
  }

  return destinataires;
}

exports.notifierNouveauContenuCFLP = onDocumentCreated(
  "{collectionName}/{docId}",
  async (event) => {
    const { collectionName, docId } = event.params;
    const rub = RUBRIQUES[collectionName];
    if (!rub) return;

    const data = event.data?.data();
    if (!data || data.publie === false || data.statut === "brouillon") return;

    const destinataires = await determinerDestinataires(collectionName, data);
    await envoyerPushUtilisateurs(destinataires, {
      title: rub.titre,
      message: data.titre || data.nom || "Un nouveau contenu est disponible.",
      contentId: docId,
      type: collectionName,
      page: rub.page,
      senderUid: data.professeurUid || data.createdBy || ""
    });
  }
);

exports.notifierBulletinPublieCFLP = onDocumentUpdated(
  "bulletins/{docId}",
  async (event) => {
    const before = event.data?.before?.data();
    const after = event.data?.after?.data();
    if (!before || !after) return;

    if (before.publie !== true && after.publie === true && after.etudiantId) {
      await envoyerPushUtilisateurs([after.etudiantId], {
        title: "Bulletin scolaire publié",
        message: `Votre bulletin (${after.periode || "Trimestre"}) est disponible.`,
        contentId: event.params.docId,
        type: "bulletins",
        page: "bulletin",
        senderUid: ""
      });
    }
  }
);
