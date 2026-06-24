import nodemailer from "nodemailer";
import jwt from "jsonwebtoken";

const JWT_DEFAULT_SECRET = "mnp_secure_session_token_key_10398";

// 1. Get Secret Key safely with fallback
export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET || JWT_DEFAULT_SECRET;
  return secret;
}

// 2. Sign real session JWT
export function signSessionToken(payload: { gmail: string; role: "admin" | "staff"; id?: string; name: string }): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: "7d" });
}

// 3. Verify real session JWT
export function verifySessionToken(token: string): any {
  try {
    return jwt.verify(token, getJwtSecret());
  } catch (err) {
    return null;
  }
}

// 4. Send Gmail OTP via Nodemailer Transporter
export async function sendOtpEmail(recipient: string, otp: string): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = parseInt(process.env.SMTP_PORT || "587", 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS || process.env.SMTP_APP_PASSWORD;

  // Let's print out to console for trace
  console.log(`[OTP TRANSACTION] Requesting dispatch of OTP code ${otp} to recipient: ${recipient}`);

  if (!user || !pass) {
    console.log(
      `[OTP MOCK MODE] Gmail/SMTP environment credentials are not configured. Falling back to Dev Console mode.`
    );
    return {
      success: true,
      error: "SMTP credentials not configured. Read OTP from dev console/response."
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465, // Use secure connection for SSL port 465
      auth: {
        user,
        pass
      }
    });

    // Verify SMTP connection config
    await transporter.verify();

    const mailOptions = {
      from: `"Doorstep Porting System" <${user}>`,
      to: recipient,
      subject: `MNP Secure Authentication Key: ${otp}`,
      html: `
        <div style="font-family: sans-serif; max-width: 500px; margin: 0 auto; padding: 25px; border: 1px solid #e1e7ec; border-radius: 12px; background-color: #ffffff;">
          <div style="text-align: center; margin-bottom: 20px;">
            <span style="font-size: 10px; font-weight: bold; letter-spacing: 1.5px; color: #10b981; text-transform: uppercase;">MNP Control Centre</span>
            <h2 style="margin: 5px 0 0; color: #010101; font-weight: 800;">Secure Login Verification</h2>
          </div>
          <p style="font-size: 14px; text-align: center; color: #4a5568; line-height: 1.6;">
            We received a request to log in to your Doorstep Mobile Number Portability account. Use the following dynamic verification key to authenticate:
          </p>
          <div style="text-align: center; margin: 30px 0;">
            <span style="font-size: 32px; font-weight: 900; letter-spacing: 6px; color: #059669; background-color: #ecfdf5; padding: 10px 24px; border-radius: 8px; border: 1px solid #10b981; display: inline-block;">
              ${otp}
            </span>
          </div>
          <p style="font-size: 11px; text-align: center; color: #9ca3af; line-height: 1.4; margin-top: 25px;">
            This validation key expires in 10 minutes. If you did not initiate this request, you can safely discard this email or contact support.
          </p>
          <hr style="border: 0; border-top: 1px dashed #e2e8f0; margin: 25px 0;" />
          <p style="font-size: 10px; text-align: center; color: #9ca3af;">
            &copy; 2026 MNP doorstep agency. All rights reserved. Registered location nodes in Mumbai, Delhi & Bangalore.
          </p>
        </div>
      `
    };

    const info = await transporter.sendMail(mailOptions);
    console.log(`[SMTP DISPATCH SUCCESS] Real SMTP email sent. MessageId: ${info.messageId}`);
    return { success: true, messageId: info.messageId };
  } catch (err: any) {
    console.error(`[SMTP DISPATCH FAILURE] Unable to send real Gmail SMTP OTP mail:`, err.message || err);
    return {
      success: false,
      error: `SMTP communication failure: ${err.message || err}`
    };
  }
}
