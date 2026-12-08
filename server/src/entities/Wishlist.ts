import { CreateDateColumn, Entity, Index, ManyToOne, PrimaryGeneratedColumn, type Relation } from "typeorm";
import { User } from "./User.js";
import { Event } from "./Event.js";

@Entity("wishlists")
@Index(["user", "event"], { unique: true })
export class Wishlist {
  @PrimaryGeneratedColumn({ type: "int" })
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: "CASCADE" })
  user!: Relation<User>;

  @ManyToOne(() => Event, { nullable: false, onDelete: "CASCADE" })
  event!: Relation<Event>;

  @CreateDateColumn()
  createdAt!: Date;
}
