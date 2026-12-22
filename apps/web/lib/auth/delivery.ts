import nodemailer from "nodemailer";

export interface OtpDelivery {
  sendCode(email: string, code: string): Promise<void>;
}

/** SMTP is deliberately replaceable; local development points at Mailpit. */
export class SmtpOtpDelivery implements OtpDelivery {
  async sendCode(email: string, code: string) {
    const host = process.env.SMTP_HOST;
    if (!host)
      throw new Error("OTP delivery is not configured (set SMTP_HOST)");
    const port = Number(process.env.SMTP_PORT ?? 1025);
    const transport = nodemailer.createTransport({
      host,
      port,
      secure: process.env.SMTP_SECURE === "true",
      ...(process.env.SMTP_USER
        ? {
            auth: {
              user: process.env.SMTP_USER,
              pass: process.env.SMTP_PASSWORD,
            },
          }
        : {}),
    });
    await transport.sendMail({
      from: process.env.AUTH_EMAIL_FROM ?? "CropCare <no-reply@cropcare.local>",
      to: email,
      subject: "Your CropCare verification code",
      text: `Your CropCare code is ${code}. It expires in 10 minutes. If you did not request it, ignore this email.`,
    });
  }
}
export const otpDelivery: OtpDelivery = new SmtpOtpDelivery();
