import { Column, CreateDateColumn, Entity, ManyToOne, PrimaryGeneratedColumn, type Relation } from "typeorm";
import { Category } from "./Category.js";

@Entity("events")
export class Event {
  @PrimaryGeneratedColumn({ type: "int" })
  id!: number;

  @Column({ type: "varchar", length: 200 })
  title!: string;

  @Column({ type: "text" })
  description!: string;

  @Column({ type: "varchar", length: 255 })
  venue!: string;

  @Column({ type: "datetime" })
  eventDate!: Date;

  @Column({ type: "decimal", precision: 10, scale: 2 })
  price!: string;

  @Column({ type: "int" })
  totalTickets!: number;

  @Column({ type: "int" })
  availableTickets!: number;

  @Column({ type: "varchar", length: 500, nullable: true })
  imageUrl!: string | null;

  @ManyToOne(() => Category, (category) => category.events, {
    nullable: false,
    onDelete: "RESTRICT",
  })
  category!: Relation<Category>;

  @CreateDateColumn()
  createdAt!: Date;
}