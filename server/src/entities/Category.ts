import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { Event } from "./Event.js";

@Entity("categories")
export class Category {
  @PrimaryGeneratedColumn({ type: "int" })
  id!: number;

  @Column({ type: "varchar", length: 100, unique: true })
  name!: string;

  @OneToMany(() => Event, (event) => event.category)
  events!: Event[];
}