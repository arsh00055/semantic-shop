# SemanticShop – AI-Powered Semantic Product Search

SemanticShop is a full-stack e-commerce application that uses AI-powered semantic search to help users find products based on the meaning of their queries rather than relying only on exact keyword matches.

The application also includes user authentication, shopping cart management, order processing, and an AI-powered order assistant.

## Features

- **Semantic Product Search:** Find relevant products using natural-language queries.
- **AI Embeddings:** Generate 768-dimensional product embeddings using Google's Gemini embedding model.
- **User Authentication:** Signup and login with JWT-based authentication and password hashing.
- **Product Management:** Browse products and view individual product details.
- **Shopping Cart:** Add, update, and remove cart items.
- **Order Management:** Place orders and view order history.
- **Order Tracking:** Track order status and status history.
- **Return Requests:** Manage product return requests.
- **AI Order Assistant:** Get assistance with order-related questions.
- **Admin Functionality:** Manage and view customer orders.

## Tech Stack

**Frontend**
- Next.js
- React
- TypeScript
- Tailwind CSS

**Backend**
- Node.js
- Express.js
- REST APIs
- JWT Authentication
- bcryptjs

**Database & AI**
- PostgreSQL
- pgvector
- Google Gemini API (`gemini-embedding-001`)

## Project Structure

```text
semantic-search-project/
├── frontend/              # Next.js frontend
├── server.js              # Express backend
├── schema.sql             # Database schema
├── seed-products.js       # Sample product data
├── embed-products.js      # Generate product embeddings
├── package.json           # Backend dependencies
├── .env.example           # Environment variable template
└── README.md
```

## Getting Started

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd semantic-search-project
```

### 2. Install backend dependencies

```bash
npm install
```

### 3. Install frontend dependencies

```bash
cd frontend
npm install
cd ..
```

### 4. Configure environment variables

Create a `.env` file in the project root using `.env.example` as a reference.

```env
PORT=5050
DATABASE_URL=your_postgresql_connection_string
GEMINI_API_KEY=your_gemini_api_key
JWT_SECRET=your_secure_random_secret
```

### 5. Set up PostgreSQL

Create a PostgreSQL database and enable the pgvector extension.

Run the database schema:

```bash
psql -d your_database_name -f schema.sql
```

Make sure pgvector is installed on your PostgreSQL server before enabling the extension.

### 6. Add sample products

```bash
node seed-products.js
```

### 7. Generate product embeddings

```bash
node embed-products.js
```

This generates and stores 768-dimensional embeddings for the sample products using Gemini.

### 8. Start the backend

From the project root:

```bash
npm start
```

The backend runs on:

`http://localhost:5050`

### 9. Start the frontend

Open another terminal:

```bash
cd frontend
npm run dev
```

Open:

`http://localhost:3000`

## Semantic Search Workflow

1. Sample products are stored in PostgreSQL.
2. Gemini generates embeddings for product names and descriptions.
3. Embeddings are stored in PostgreSQL using pgvector.
4. When a user searches, Gemini generates an embedding for the search query.
5. PostgreSQL compares the query embedding with stored product embeddings using vector similarity.
6. The application returns the top matching products that meet the similarity threshold.

## Future Improvements

- Improve product discovery and search relevance.
- Add more product categories and sample data.
- Enhance the user interface and shopping experience.

## License

This project is licensed under the MIT License.
