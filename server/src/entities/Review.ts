import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from "typeorm";
import { User } from "./User.js";
import { Event } from "./Event.js";

@Entity("reviews")
// One review per customer per event, enforced by the database itself
@Index(["user", "event"], { unique: true })
export class Review {
  @PrimaryGeneratedColumn({ type: "int" })
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: "CASCADE" })
  user!: Relation<User>;

  @ManyToOne(() => Event, { nullable: false, onDelete: "CASCADE" })
  event!: Relation<Event>;

  // 1 to 5 stars
  @Column({ type: "int" })
  rating!: number;

  @Column({ type: "varchar", length: 1000, nullable: true })
  comment!: string | null;

  @CreateDateColumn()
  createdAt!: Date;
}