import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from "typeorm";

export type UserRole = "customer" | "admin";

@Entity("users")
export class User {
  @PrimaryGeneratedColumn({ type: "int" })
  id!: number;

  @Column({ type: "varchar", length: 255, unique: true })
  email!: string;

  @Column({ type: "varchar", length: 150 })
  name!: string;

  @Column({ type: "varchar", length:255, nullable: true })
  avatar!: string | null;

  @Column({ type: "varchar", length: 100, unique: true, nullable: true })
  googleId!: string | null;

  @Column({ type: "varchar", length: 255, nullable: true, select: false })
  passwordHash!: string | null;
  
  @Column({ type: "enum", enum: ["customer", "admin"], default: "customer" })
  role!: UserRole;

  @Column({ type: "boolean", default: false })
  emailVerified!: boolean;

  @CreateDateColumn()
  createdAt!: Date;
}