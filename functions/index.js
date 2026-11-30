
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");
const logger = require("firebase-functions/logger");

initializeApp();

const db = getFirestore();
const messaging = getMessaging();

exports.envoyerNotificationPushCFLP = onDocumentCreated(
  "notifications/{recipientUid}/items/{notificationId}",
  async (event) => {
    const data = event.data?.data();

    if (!data) return;

    const recipientUid = event.params.recipientUid;
    const notificationId = event.params.notificationId;

    try {
      const tokensSnap = await db
        .collection("users")
        .doc(recipientUid)
        .collection("fcm_tokens")
        .get();

      if (tokensSnap.empty) {
        logger.info("Aucun appareil enregistré", { recipientUid });
        return;
      }

      const tokens = tokensSnap.docs
        .map((doc) => ({
          token: doc.data().token || doc.id,
          ref: doc.ref
        }))
        .filter((item) => !!item.token);

      const title = String(data.title || "Notification CFLP");
      const body = String(
        data.message || "Un nouveau contenu est disponible."
      );

      const url = "./index.html";

      for (let i = 0; i < tokens.length; i += 500) {
        const batch = tokens.slice(i, i + 500);

        const response = await messaging.sendEachForMulticast({
          tokens: batch.map((item) => item.token),

          notification: {
            title,
            body
          },

          data: {
            title,
            message: body,
            notificationId,
            url
          },

          webpush: {
            notification: {
              icon: "./icon-192.png",
              badge: "./icon-192.png",
              tag: notificationId,
              renotify: true
            },
            fcmOptions: {
              link: "./index.html"
            }
          }
        });

        const deletions = [];

        response.responses.forEach((result, index) => {
          if (
            !result.success &&
            (
              result.error?.code ===
                "messaging/registration-token-not-registered" ||
              result.error?.code ===
                "messaging/invalid-registration-token"
            )
          ) {
            deletions.push(batch[index].ref.delete());
          }
        });

        await Promise.all(deletions);

        logger.info("Résultat notification push", {
          recipientUid,
          success: response.successCount,
          failure: response.failureCount
        });
      }
    } catch (error) {
      logger.error("Erreur notification push CFLP", {
        recipientUid,
        error: error.message
      });
      throw error;
    }
  }
);
