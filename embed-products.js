
require("dotenv").config();

const { GoogleGenAI } = require("@google/genai");
const { Pool } = require("pg");

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function generateEmbedding(text) {
  const response = await ai.models.embedContent({
    model: "gemini-embedding-001",
    contents: text,
    config: {
      taskType: "RETRIEVAL_DOCUMENT",
      outputDimensionality: 768,
    },
  });

  const values = response.embeddings[0].values;

  // Normalize the 768-dimensional vector.
  const magnitude = Math.sqrt(
    values.reduce((sum, value) => sum + value * value, 0)
  );

  return values.map((value) => value / magnitude);
}

async function main() {
  try {
    const result = await pool.query(
      "SELECT id, name, description FROM products ORDER BY id"
    );

    for (const product of result.rows) {
      const text = `${product.name}: ${product.description}`;
      const embedding = await generateEmbedding(text);

      await pool.query(
        "UPDATE products SET embedding = $1::vector WHERE id = $2",
        [`[${embedding.join(",")}]`, product.id]
      );

      console.log(`Embedded: ${product.name}`);
    }

    console.log("All product embeddings saved!");
  } catch (error) {
    console.error("Embedding failed:", error.message);
  } finally {
    await pool.end();
  }
}

main();
