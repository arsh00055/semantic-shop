
require("dotenv").config();
const { Pool } = require("pg");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const products = [
  {
    name: "Trail Running Shoes",
    description: "Lightweight shoes with strong grip for running on rough outdoor trails.",
    image_url: null,
  },
  {
    name: "Formal Leather Shoes",
    description: "Classic leather shoes for office wear, meetings, and formal occasions.",
    image_url: null,
  },
  {
    name: "Wireless Earbuds",
    description: "Compact wireless earbuds for music, calls, commuting, and workouts.",
    image_url: null,
  },
  {
    name: "Bluetooth Speaker",
    description: "Portable speaker for playing music at home, outdoors, and parties.",
    image_url: null,
  },
  {
    name: "Mechanical Keyboard",
    description: "Responsive mechanical keyboard for programming, typing, and gaming.",
    image_url: null,
  },
  {
    name: "Ergonomic Office Chair",
    description: "Adjustable chair with lumbar support for comfortable long working hours.",
    image_url: null,
  },
  {
    name: "Laptop Stand",
    description: "Desk stand that raises a laptop to improve screen height and posture.",
    image_url: null,
  },
  {
    name: "USB-C Hub",
    description: "Multiport adapter for connecting monitors, USB devices, and accessories to a laptop.",
    image_url: null,
  },
  {
    name: "Power Bank",
    description: "Portable battery for charging phones and other devices while travelling.",
    image_url: null,
  },
  {
    name: "Smart Watch",
    description: "Wearable device for tracking activity, workouts, notifications, and heart rate.",
    image_url: null,
  },
  {
    name: "Yoga Blocks",
    description: "Support blocks that help with balance, stretching, and yoga poses.",
    image_url: null,
  },
  {
    name: "Resistance Bands",
    description: "Elastic exercise bands for strength training, stretching, and home workouts.",
    image_url: null,
  },
  {
    name: "Dumbbell Set",
    description: "Hand weights for strength training and muscle-building exercises at home.",
    image_url: null,
  },
  {
    name: "Insulated Travel Mug",
    description: "Reusable insulated mug that keeps coffee and tea warm while travelling.",
    image_url: null,
  },
  {
    name: "Air Purifier",
    description: "Indoor appliance that filters airborne dust and other particles from room air.",
    image_url: null,
  },
  {
    name: "Desk Lamp",
    description: "Adjustable LED lamp for reading, studying, and working at a desk.",
    image_url: null,
  },
  {
    name: "External SSD",
    description: "Fast portable storage drive for backups, files, photos, and development projects.",
    image_url: null,
  },
  {
    name: "Webcam",
    description: "USB camera for online meetings, video calls, interviews, and streaming.",
    image_url: null,
  },
  {
    name: "Gaming Controller",
    description: "Gamepad for playing PC games and compatible video games.",
    image_url: null,
  },
  {
    name: "Electric Toothbrush",
    description: "Rechargeable toothbrush designed for convenient daily oral hygiene.",
    image_url: null,
  },
];

async function seedProducts() {
  try {
    for (const product of products) {
      await pool.query(
  `INSERT INTO products (name, description, image_url)
   SELECT $1::text, $2::text, $3::text
   WHERE NOT EXISTS (
     SELECT 1
     FROM products
     WHERE name = $1::text
   )`,
  [product.name, product.description, product.image_url]
);
    }

    console.log("Product seeding completed.");
  } catch (error) {
    console.error("Seeding failed:", error.message);
  } finally {
    await pool.end();
  }
}

seedProducts();
