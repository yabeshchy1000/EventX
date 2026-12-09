import "dotenv/config"

const required = [
  "PORT", 
  "CLIENT_URL",
  "DB_HOST",
  "DB_PORT",
  "DB_USER",
  "DB_PASSWORD",
  "DB_NAME",
  "JWT_SECRET",
  "GOOGLE_CLIENT_ID",
  "BREVO_API_KEY",
  "MAIL_FROM",
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
] as const;

for (const key of required) {
  if (!process.env[key]) {
    throw new Error (`Missing environment variable: ${key}`);
  }
}

if ((process.env.JWT_SECRET as string).length <32) {
  throw new Error("JWT_SECRET must be at least 32 characters");
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",

  // Only for the very first deploy: lets TypeORM create the tables. Turn it off afterwards.
  dbSynchronize: process.env.DB_SYNCHRONIZE === "true",

  port: Number(process.env.PORT),
  clientUrl: process.env.CLIENT_URL as string,
  db: {
    host: process.env.DB_HOST as string,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER as string,
    password: process.env.DB_PASSWORD as string,
    database: process.env.DB_NAME as string,
  },
  jwt: {
    secret: process.env.JWT_SECRET as string,
    accessExpiresInSeconds: Number(process.env.JWT_ACCESS_EXPIRES_IN_SECONDS ?? 900),
    refreshExpiresInDays: Number(process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS ?? 7),
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID as string,
  },
  mail: {
    apiKey: process.env.BREVO_API_KEY as string,
    from: process.env.MAIL_FROM as string,
  },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME as string,
    apiKey: process.env.CLOUDINARY_API_KEY as string,
    apiSecret: process.env.CLOUDINARY_API_SECRET as string,
  },
  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY ?? "",
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
    currency: (process.env.STRIPE_CURRENCY ?? "npr").toLowerCase(),
  },
};

