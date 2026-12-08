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
  { title: "Nepali Rock Night 2027", description: "An energetic live rock concert featuring popular Nepali rock bands.", venue: "Bhrikutimandap, Kathmandu", category: "Music", inDays: 16, price: "1000.00", total: 250 },
  { title: "Jazz Under the Stars", description: "Enjoy a relaxing outdoor jazz performance by talented local musicians.", venue: "Garden of Dreams, Kathmandu", category: "Music", inDays: 32, price: "1500.00", total: 100 },
  { title: "AI and Machine Learning Conference", description: "Explore artificial intelligence, machine learning and their real-world applications.", venue: "Hotel Yak & Yeti, Kathmandu", category: "Technology", inDays: 22, price: "2000.00", total: 200 },
  { title: "Web Development Bootcamp", description: "Learn modern frontend and backend development through practical coding sessions.", venue: "IT Training Center, Lalitpur", category: "Technology", inDays: 5, price: "700.00", total: 50 },
  { title: "Cybersecurity Awareness Workshop", description: "Learn about online security, ethical hacking and protecting personal data.", venue: "Kantipur Engineering College, Lalitpur", category: "Technology", inDays: 40, price: "500.00", total: 100 },
  { title: "National Basketball Tournament", description: "Watch competitive basketball matches featuring teams from across Nepal.", venue: "National Sports Council, Kathmandu", category: "Sports", inDays: 12, price: "400.00", total: 300 },
  { title: "Mountain Bike Challenge", description: "An exciting mountain biking competition through scenic trails.", venue: "Sarangkot, Pokhara", category: "Sports", inDays: 28, price: "1200.00", total: 100 },
  { title: "College Cricket League", description: "Inter-college cricket competition bringing together talented young players.", venue: "TU International Cricket Ground, Kirtipur", category: "Sports", inDays: 50, price: "200.00", total: 500 },
  { title: "Nepali Traditional Food Festival", description: "Discover traditional Nepali dishes, regional flavours and local food culture.", venue: "Tundikhel, Kathmandu", category: "Food & Drink", inDays: 19, price: "300.00", total: 400 },
  { title: "Coffee Lovers Meetup", description: "Explore specialty coffee, brewing techniques and coffee tasting experiences.", venue: "Lakeside Coffee House, Pokhara", category: "Food & Drink", inDays: 7, price: "600.00", total: 60 },
  { title: "Nepali Handicraft Exhibition", description: "Explore handmade crafts, traditional artwork and products from local artisans.", venue: "Patan Durbar Square, Lalitpur", category: "Art & Culture", inDays: 24, price: "100.00", total: 150 },
  { title: "Photography and Visual Arts Show", description: "An exhibition showcasing creative photography and visual storytelling.", venue: "Nepal Art Council, Kathmandu", category: "Art & Culture", inDays: 38, price: "250.00", total: 100 },
  { title: "Entrepreneurship and Innovation Summit", description: "Connect with entrepreneurs and learn about building successful startups.", venue: "Soaltee Hotel, Kathmandu", category: "Business", inDays: 15, price: "1800.00", total: 180 },
  { title: "Digital Marketing Masterclass", description: "Learn SEO, social media marketing, content strategy and online advertising.", venue: "Business Center, Lalitpur", category: "Business", inDays: 10, price: "900.00", total: 75 },
  { title: "Investment and Finance Forum", description: "Discuss financial planning, investment opportunities and Nepal's business landscape.", venue: "Hotel Annapurna, Kathmandu", category: "Business", inDays: 42, price: "2200.00", total: 120 },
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