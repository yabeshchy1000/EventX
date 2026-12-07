import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";
import { User } from "./User.js";

@Entity("email_verifications")
export class EmailVerification {
  @PrimaryGeneratedColumn({ type: "int" })
  id!: number;

  @Column({ type: "int", unique: true })
  userId!: number;

  @Column({ type: "char", length: 64 })
  codeHash!: string;

  @Column({ type: "datetime" })
  expiresAt!: Date;

  @Column({ type: "int", default: 0 })
  attempts!: number;

  @Column({ type: "datetime" })
  lastSentAt!: Date;
}