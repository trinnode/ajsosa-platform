import { verifySmtpConnection } from "../src/lib/mailer";

verifySmtpConnection()
  .then(() => process.stdout.write("SMTP connection and authentication verified.\n"))
  .catch(error => {
    process.stderr.write("SMTP verification failed: " + (error instanceof Error ? error.message : "unknown error") + "\n");
    process.exitCode = 1;
  });
