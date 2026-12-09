import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  type Relation,
} from "typeorm";
import { User } from "./User.js";
import { Event } from "./Event.js";

export type BookingStatus = "pending" | "confirmed" | "cancelled";

@Entity("bookings")
export class Booking {
  @PrimaryGeneratedColumn({ type: "int" })
  id!: number;

  // Shown to the customer and checked at the gate, e.g. EX-1A2B3C4D5E6F
  @Column({ type: "varchar", length: 20, unique: true })
  reference!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: "CASCADE" })
  user!: Relation<User>;

  // RESTRICT: an event that has bookings can never be deleted
  @ManyToOne(() => Event, { nullable: false, onDelete: "RESTRICT" })
  event!: Relation<Event>;

  @Column({ type: "int" })
  quantity!: number;

  // The price at the time of booking (the event price may change later)
  @Column({ type: "decimal", precision: 10, scale: 2 })
  unitPrice!: string;

  @Column({ type: "decimal", precision: 12, scale: 2 })
  totalAmount!: string;

  @Column({ type: "varchar", length: 20, default: "pending" })
  status!: BookingStatus;

  @Column({ type: "datetime", nullable: true })
  cancelledAt!: Date | null;

  @CreateDateColumn()
  createdAt!: Date;

  @Column({ type: "varchar", length: 255, nullable: true, unique: true })
  stripeSessionId!: string | null;

  @Column({ type: "datetime", nullable: true })
  expiresAt!: Date | null;

  // Stripe payment id, needed later to refund this booking
  @Column({ type: "varchar", length: 255, nullable: true })
  paymentIntentId!: string | null;

  @Column({ type: "datetime", nullable: true })
  paidAt!: Date | null;

  @Column({ type: "datetime", nullable: true })
  refundedAt!: Date | null;

  @Column({ type: "varchar", length: 255, nullable: true })
  refundId!: string | null;
}