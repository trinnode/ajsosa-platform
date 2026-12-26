import { sendTransactionalEmail } from "../src/lib/mailer";

async function main() {
  if (process.env.SMTP_SEND_TEST !== "YES") throw new Error("Set SMTP_SEND_TEST=YES to authorise a test message");
  const to = process.env.SMTP_TEST_TO;
  if (!to) throw new Error("SMTP_TEST_TO is required");
  const result = await sendTransactionalEmail({
    to,
    subject: "AJSOSA transactional email delivery test",
    html: "<p>This is a test message confirming the AJSOSA transactional email path.</p>",
    text: "This is a test message confirming the AJSOSA transactional email path.",
  });
  process.stdout.write(JSON.stringify({ accepted: result.accepted, rejected: result.rejected, messageId: result.messageId }) + "\n");
  if (result.accepted !== 1 || result.rejected !== 0) throw new Error("SMTP did not accept the test recipient");
}

main().catch(error => {
  process.stderr.write("SMTP test send failed: " + (error instanceof Error ? error.message : "unknown error") + "\n");
  process.exitCode = 1;
});
