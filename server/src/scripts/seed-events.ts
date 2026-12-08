import "reflect-metadata";
import { AppDataSource } from "../config/data-source.js";
import { Category } from "../entities/Category.js";
import { Event } from "../entities/Event.js";

const categoryNames = [
  "Music",
  "Technology",
  "Sports",
  "Food & Drink",
  "Art & Culture",
  "Business",
];

interface Sample {
  title: string;
  description: string;
  venue: string;
  category: string;
  inDays: number;
  price: string;
  total: number;
  available?: number;
}

const samples: Sample[] = [
  { title: "Kathmandu Music Festival", description: "A two-day live music festival with local and international artists.", venue: "Tundikhel, Kathmandu", category: "Music", inDays: 20, price: "1200.00", total: 150 },
  { title: "Acoustic Evening Live", description: "An intimate acoustic night by the lake with local singer-songwriters.", venue: "Lakeside, Pokhara", category: "Music", inDays: 9, price: "800.00", total: 80 },
  { title: "Himalayan Tech Summit 2027", description: "Talks, demos and networking with developers and founders from the region.", venue: "Convention Hall, Kathmandu", category: "Technology", inDays: 35, price: "2500.00", total: 300 },
  { title: "React and Node Workshop", description: "A hands-on one-day workshop building a full-stack app from scratch.", venue: "Tech Hub, Lalitpur", category: "Technology", inDays: 6, price: "500.00", total: 40 },
  { title: "Pokhara Marathon", description: "Run along the lake in a half marathon open to all fitness levels.", venue: "Fewa Lakeside, Pokhara", category: "Sports", inDays: 45, price: "1500.00", total: 500 },
  { title: "Futsal Championship Finals", description: "The final matches of the inter-college futsal championship.", venue: "City Futsal Arena, Kathmandu", category: "Sports", inDays: 14, price: "300.00", total: 200 },
  { title: "Street Food Carnival", description: "Dozens of stalls serving street food favourites. Free entry.", venue: "Bhrikutimandap, Kathmandu", category: "Food & Drink", inDays: 11, price: "0.00", total: 1000 },
  { title: "Wine and Cheese Tasting", description: "A guided tasting evening with a rooftop view.", venue: "Rooftop Lounge, Lalitpur", category: "Food & Drink", inDays: 27, price: "3500.00", total: 30, available: 0 },
  { title: "Modern Art Exhibition", description: "Paintings and installations from emerging Nepali artists.", venue: "Art Gallery, Patan", category: "Art & Culture", inDays: 18, price: "200.00", total: 120 },
  { title: "Startup Pitch Night", description: "Ten early-stage startups pitch to a panel of investors.", venue: "Co-working Space, Kathmandu", category: "Business", inDays: 8, price: "400.00", total: 60, available: 3 },
];

await AppDataSource.initialize();

const categoryRepo = AppDataSource.getRepository(Category);
const eventRepo = AppDataSource.getRepository(Event);

const categories = new Map<string, Category>();
for (const name of categoryNames) {
  let category = await categoryRepo.findOneBy({ name });
  if (!category) category = await categoryRepo.save(categoryRepo.create({ name }));
  categories.set(name, category);
}

let created = 0;
for (const sample of samples) {
  const exists = await eventRepo.findOneBy({ title: sample.title });
  if (exists) continue;

  const eventDate = new Date(Date.now() + sample.inDays * 24 * 60 * 60 * 1000);
  eventDate.setHours(18, 0, 0, 0);

  await eventRepo.save(
    eventRepo.create({
      title: sample.title,
      description: sample.description,
      venue: sample.venue,
      eventDate,
      price: sample.price,
      totalTickets: sample.total,
      availableTickets: sample.available ?? sample.total,
      imageUrl: null,
      category: categories.get(sample.category)!,
    })
  );
  created++;
}

console.log(`Seed done. ${created} new events created.`);
await AppDataSource.destroy();