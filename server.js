require("dotenv").config();

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const express = require("express");
const { Pool } = require("pg");
const cors = require("cors");
const { GoogleGenAI } = require("@google/genai");

const app = express();

app.use(cors());
app.use(express.json());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

// ============================================
// AUTHENTICATION MIDDLEWARE
// ============================================

function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Please log in first",
    });
  }

  const token = authHeader.split(" ")[1];

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (error) {
    return res.status(401).json({
      error: "Invalid or expired token",
    });
  }
}

// ============================================
// SIGNUP
// ============================================

app.post("/api/auth/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        error: "Name, email and password are required",
      });
    }

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName || cleanName.length > 100) {
      return res.status(400).json({
        error: "Name must be between 1 and 100 characters",
      });
    }

    if (
      cleanEmail.length > 255 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
      return res.status(400).json({
        error: "Please provide a valid email address",
      });
    }

    if (
      password.length < 8 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      return res.status(400).json({
        error: "Password must be at least 8 characters and no more than 72 bytes",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING
       RETURNING id, name, email`,
      [cleanName, cleanEmail, passwordHash]
    );

    if (result.rowCount === 0) {
      return res.status(409).json({
        error: "An account with this email already exists",
      });
    }

    return res.status(201).json({
      message: "Account created successfully. Please log in.",
      user: result.rows[0],
    });
  } catch (error) {
    console.error("Signup failed:", error.message);

    return res.status(500).json({
      error: "Could not create account",
    });
  }
});

// ============================================
// LOGIN
// ============================================

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim()
    ) {
      return res.status(400).json({
        error: "Email and password are required",
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    const result = await pool.query(
     `SELECT id, name, email, password_hash, role
 FROM users
 WHERE email = $1`,
      [cleanEmail]
    );

    const user = result.rows[0];

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({
        error: "Invalid email or password",
      });
    }

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is not configured");

      return res.status(500).json({
        error: "Authentication is not configured",
      });
    }

    const token = jwt.sign(
      {
     userId: user.id,
email: user.email,
role: user.role,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "1h",
      }
    );

    return res.json({
      message: "Login successful",
      token,
    user: {
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
},

    });
  } catch (error) {
    console.error("Login failed:", error.message);

    return res.status(500).json({
      error: "Could not log in",
    });
  }
});

// ============================================
// GET CURRENT LOGGED-IN USER
// ============================================

app.get("/api/auth/me", authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, name, email, created_at
       FROM users
       WHERE id = $1`,
      [req.user.userId]
    );

    if (result.rowCount === 0) {
      return res.status(401).json({
        error: "User account not found",
      });
    }

    return res.json({
      user: result.rows[0],
    });
  } catch (error) {
    console.error("Fetching current user failed:", error.message);

    return res.status(500).json({
      error: "Could not fetch user",
    });
  }
});

// ============================================
// GEMINI QUERY EMBEDDINGS
// ============================================

async function generateQueryEmbedding(text) {
  const response = await ai.models.embedContent({
    model: "gemini-embedding-001",
    contents: text,
    config: {
      taskType: "RETRIEVAL_QUERY",
      outputDimensionality: 768,
    },
  });

  const values = response.embeddings[0].values;

  const magnitude = Math.sqrt(
    values.reduce((sum, value) => sum + value * value, 0)
  );

  if (magnitude === 0) {
    throw new Error("Gemini returned a zero embedding vector");
  }

  return values.map((value) => value / magnitude);
}

// ============================================
// HEALTH CHECK
// ============================================

app.get("/", (req, res) => {
  res.json({
    message: "Semantic Search API is running",
  });
});

// ============================================
// GET ALL PRODUCTS
// ============================================

app.get("/api/products", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, name, description, image_url, price
       FROM products
       ORDER BY id`
    );

    return res.json(result.rows);
  } catch (error) {
    console.error("Database query failed:", error.message);

    return res.status(500).json({
      error: "Failed to fetch products",
    });
  }
});

// ============================================
// GET SINGLE PRODUCT DETAILS
// ============================================

app.get("/api/products/:id", async (req, res) => {
  try {
    const productId = Number(req.params.id);

    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({
        error: "Invalid product ID",
      });
    }

    const result = await pool.query(
      `SELECT id, name, description, image_url, price
       FROM products
       WHERE id = $1`,
      [productId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: "Product not found",
      });
    }

    return res.json({
      product: result.rows[0],
    });
  } catch (error) {
    console.error("Failed to fetch product details:", error.message);

    return res.status(500).json({
      error: "Failed to fetch product details",
    });
  }
});

// ============================================
// SEMANTIC PRODUCT SEARCH
// ============================================

app.get("/api/search", async (req, res) => {
  try {
    const query = req.query.q;

    if (typeof query !== "string" || !query.trim()) {
      return res.status(400).json({
        error: "Please provide a search query",
      });
    }

    const embedding = await generateQueryEmbedding(query.trim());
    const vector = `[${embedding.join(",")}]`;

    const result = await pool.query(
      `SELECT
         id,
         name,
         description,
         image_url,
         price,
         1 - (embedding <=> $1::vector) AS similarity
       FROM products
       WHERE embedding IS NOT NULL
         AND 1 - (embedding <=> $1::vector) >= 0.65
       ORDER BY embedding <=> $1::vector
       LIMIT 5`,
      [vector]
    );

    return res.json({
      query: query.trim(),
      results: result.rows,
    });
  } catch (error) {
    console.error("Semantic search failed:", error.message);

    return res.status(500).json({
      error: "Semantic search failed",
    });
  }
});

// ============================================
// GEMINI RETRY HELPER
// ============================================

async function withGeminiRetry(operation, maxAttempts = 3) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      const message = error.message || "";

      const status = Number(
        error.status || error.code || error.error?.code
      );

      const isRetryable =
        [429, 500, 502, 503, 504].includes(status) ||
        /UNAVAILABLE|high demand|temporarily unavailable/i.test(message);

      if (!isRetryable || attempt === maxAttempts) {
        console.error("Gemini request failed:", message);
        throw error;
      }

      const delay = 1000 * Math.pow(2, attempt - 1);

      console.error("Actual Gemini error:", message);

      console.log(
        `Gemini request failed. Retrying in ${delay / 1000} seconds...`
      );

      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

// ============================================
// ORDER ASSISTANT
// ============================================


// ============================================
// SMART AI SHOPPING ASSISTANT
// ============================================

app.post(
  "/api/orders/assistant",
  authenticateToken,
  async (req, res) => {
    try {
      const userId = req.user.userId;

      const query =
        typeof req.body.query === "string"
          ? req.body.query.trim()
          : "";

      if (!query) {
        return res.status(400).json({
          error: "Please provide a question",
        });
      }

      if (query.length > 2000) {
        return res.status(400).json({
          error: "Question must be 2000 characters or fewer",
        });
      }

      // ----------------------------------------
      // 1. CUSTOMER ORDER SUMMARY
      // ----------------------------------------

     const summaryResult = await pool.query(
  `SELECT
     COUNT(*)::int AS total_orders,

     COALESCE(SUM(total_amount), 0) AS total_spending,

     COUNT(*) FILTER (
       WHERE LOWER(status) = 'delivered'
     )::int AS delivered_orders,

     COUNT(*) FILTER (
       WHERE LOWER(status) = 'shipped'
     )::int AS shipped_orders,

     COUNT(*) FILTER (
       WHERE LOWER(status) = 'confirmed'
     )::int AS confirmed_orders,
     COUNT(*) FILTER (
  WHERE LOWER(status) = 'placed'
)::int AS placed_orders,

     COUNT(*) FILTER (
       WHERE LOWER(status) IN (
         'placed',
         'confirmed',
         'shipped',
         'out_for_delivery'
       )
     )::int AS pending_orders

   FROM orders
   WHERE user_id = $1`,
  [userId]
);
      // ----------------------------------------
      // 2. COMPLETE CUSTOMER ORDER HISTORY
      // ----------------------------------------

      const ordersResult = await pool.query(
        `SELECT
           o.id,
           o.status,
           o.total_amount,
           o.shipping_address,
           o.created_at,
           o.expected_delivery_date,
           o.delivered_at,
           o.tracking_number,
           o.courier_name,
           o.return_window_days,
           o.return_deadline,
           o.return_status,

           COALESCE(
             (
               SELECT json_agg(
                 json_build_object(
                   'product_id', oi.product_id,
                   'name', p.name,
                   'quantity', oi.quantity,
                   'unit_price', oi.unit_price,
                   'subtotal', oi.quantity * oi.unit_price
                 )
               )
               FROM order_items oi
               LEFT JOIN products p ON p.id = oi.product_id
               WHERE oi.order_id = o.id
             ),
             '[]'::json
           ) AS items,

           COALESCE(
             (
               SELECT json_agg(
                 json_build_object(
                   'status', h.status,
                   'description', h.description,
                   'updated_at', h.updated_at
                 )
                 ORDER BY h.updated_at ASC
               )
               FROM order_status_history h
               WHERE h.order_id = o.id
             ),
             '[]'::json
           ) AS tracking_history

         FROM orders o
         WHERE o.user_id = $1
         ORDER BY o.created_at DESC`,
        [userId]
      );


      // ----------------------------------------
      // 2A. HANDLE DATE-BASED PURCHASE QUESTIONS
      // ----------------------------------------

      const normalizedQuery = query.toLowerCase();

      const isLastWeekQuestion =
        /\b(last week|past week|previous week|last 7 days)\b/i.test(normalizedQuery);

      const isYesterdayQuestion =
        /\byesterday\b/i.test(normalizedQuery);

      const isTodayQuestion =
        /\btoday\b/i.test(normalizedQuery);

      if (isLastWeekQuestion || isYesterdayQuestion || isTodayQuestion) {
        const dateParts = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Kolkata",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).formatToParts(new Date());

        const year = Number(dateParts.find(p => p.type === "year").value);
        const month = Number(dateParts.find(p => p.type === "month").value);
        const day = Number(dateParts.find(p => p.type === "day").value);

        const today = new Date(Date.UTC(year, month - 1, day));

        const getDateString = date => date.toISOString().slice(0, 10);

        const todayDate = getDateString(today);

        const yesterday = new Date(today);
        yesterday.setUTCDate(yesterday.getUTCDate() - 1);

        const yesterdayDate = getDateString(yesterday);

        const lastWeekStart = new Date(today);
        lastWeekStart.setUTCDate(lastWeekStart.getUTCDate() - 7);

        const startDate = getDateString(lastWeekStart);

        let matchingOrders = [];
        let periodLabel = "";

        const getOrderDate = order =>
          new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Kolkata",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).format(new Date(order.created_at));

        if (isTodayQuestion) {
          matchingOrders = ordersResult.rows.filter(
            order => getOrderDate(order) === todayDate
          );
          periodLabel = "today";
        } else if (isYesterdayQuestion) {
          matchingOrders = ordersResult.rows.filter(
            order => getOrderDate(order) === yesterdayDate
          );
          periodLabel = "yesterday";
        } else {
          matchingOrders = ordersResult.rows.filter(order => {
            const orderDate = getOrderDate(order);
            return orderDate >= startDate && orderDate < todayDate;
          });
          periodLabel = "during the last 7 complete days";
        }

        const formatDate = date =>
          new Intl.DateTimeFormat("en-IN", {
            timeZone: "Asia/Kolkata",
            day: "numeric",
            month: "long",
            year: "numeric",
          }).format(new Date(`${date}T00:00:00+05:30`));

        if (matchingOrders.length === 0) {
          let answer;

          if (isTodayQuestion) {
            answer = "You haven't placed any orders today.";
          } else if (isYesterdayQuestion) {
            answer = `You didn't place any orders yesterday (${formatDate(yesterdayDate)}).`;
          } else {
            const previousDay = new Date(today);
            previousDay.setUTCDate(previousDay.getUTCDate() - 1);

            answer = `You haven't placed any orders during the last 7 complete days (${formatDate(startDate)} to ${formatDate(getDateString(previousDay))}).`;
          }

          return res.json({
            answer,
            context: {
              date_based_query: true,
              period: periodLabel,
              orders_found: 0,
            },
          });
        }

        const orderDetails = matchingOrders.map(order => {
          const items = Array.isArray(order.items) ? order.items : [];

          return `Order #${order.id}
Date: ${formatDate(getOrderDate(order))}
Status: ${order.status}
Total: ₹${Number(order.total_amount).toFixed(2)}
Items: ${items.map(item => `${item.name} (Quantity: ${item.quantity})`).join(", ")}`;
        });

        return res.json({
          answer: `Here are your purchases ${periodLabel}:\n\n${orderDetails.join("\n\n")}`,
          context: {
            date_based_query: true,
            period: periodLabel,
            orders_found: matchingOrders.length,
          },
        });
      }
      // ----------------------------------------
// ORDER STATISTICS QUESTION DETECTION
// ----------------------------------------

const normalizedStatsQuery = query.toLowerCase();

const asksTotalSpending =
  /\b(total spent|total spending|how much.*spent|spent.*total|overall spending|total amount.*spent)\b/i.test(normalizedStatsQuery);

const asksTotalOrders =
  /\b(how many orders have i placed|how many orders did i place|how many orders have i made|total number of orders|total orders|number of orders|my order count)\b/i.test(normalizedStatsQuery);

const asksDeliveredOrders =
  /\b(delivered orders|how many.*delivered|number of.*delivered)\b/i.test(normalizedStatsQuery);

const asksShippedOrders =
  /\b(shipped orders|how many.*shipped|number of.*shipped|which orders.*shipped|orders.*currently shipped)\b/i.test(normalizedStatsQuery);

const asksConfirmedOrders =
  /\b(confirmed orders|how many.*confirmed|number of.*confirmed|which orders.*confirmed)\b/i.test(normalizedStatsQuery);

const asksPlacedOrders =
  /\b(placed orders|how many.*placed|number of.*placed|which orders.*placed|orders with status placed)\b/i.test(normalizedStatsQuery);

const asksPendingOrders =
  /\b(pending orders|how many.*pending|processing orders|orders.*pending)\b/i.test(normalizedStatsQuery);


      // ----------------------------------------
      // 2B. HANDLE ORDER STATISTICS QUESTIONS
      // ----------------------------------------

     if (
  asksTotalSpending ||
  asksTotalOrders ||
  asksDeliveredOrders ||
  asksShippedOrders ||
  asksConfirmedOrders ||
  asksPlacedOrders ||
  asksPendingOrders
) {
  const stats = summaryResult.rows[0];

  let answer = "";

  if (asksTotalSpending) {
    answer = `You have spent a total of ₹${Number(stats.total_spending).toFixed(2)} across ${stats.total_orders} orders.`;

  } else if (asksTotalOrders) {
    answer = `You have placed ${stats.total_orders} orders in total.`;

  } else if (asksDeliveredOrders) {
    answer = `You have ${stats.delivered_orders} delivered orders.`;

  } else if (asksShippedOrders) {
    answer = `You currently have ${stats.shipped_orders} shipped orders.`;

  } else if (asksConfirmedOrders) {
    answer = `You currently have ${stats.confirmed_orders} confirmed orders.`;

  } else if (asksPlacedOrders) {
    const placedOrders = ordersResult.rows.filter(
      (order) => order.status.toLowerCase() === "placed"
    );

    if (normalizedStatsQuery.includes("which orders")) {
      answer =
        placedOrders.length === 0
          ? "You don't have any placed orders."
          : `You have ${placedOrders.length} placed order(s):\n\n` +
            placedOrders.map((order) => {
              const products = order.items
                .map((item) => `${item.name} (Quantity: ${item.quantity})`)
                .join(", ");

              return `Order #${order.id}\nProducts: ${products}\nTotal: ₹${Number(order.total_amount).toFixed(2)}`;
            }).join("\n\n");
    } else {
      answer = `You currently have ${stats.placed_orders} placed orders.`;
    }

  } else if (asksPendingOrders) {
    answer = `You have ${stats.pending_orders} pending or processing orders.`;
  }

  return res.json({
    answer,
    context: {
      statistics_query: true,
      total_orders: stats.total_orders,
      total_spending: Number(stats.total_spending),
      delivered_orders: stats.delivered_orders,
      pending_orders: stats.pending_orders,
      confirmed_orders: stats.confirmed_orders,
      placed_orders: stats.placed_orders,
      shipped_orders: stats.shipped_orders,
    },
  });
}

      // ----------------------------------------
      // 3. CUSTOMER CURRENT CART
      // ----------------------------------------

      const cartResult = await pool.query(
        `SELECT
           ci.id,
           ci.product_id,
           ci.quantity,
           p.name,
           p.description,
           p.price,
           ci.quantity * p.price AS subtotal
         FROM carts c
         JOIN cart_items ci ON ci.cart_id = c.id
         JOIN products p ON p.id = ci.product_id
         WHERE c.user_id = $1
         ORDER BY ci.id DESC`,
        [userId]
      );

      const cartItems = cartResult.rows;

      const cartSummary = {
        distinct_products: cartItems.length,
        total_quantity: cartItems.reduce(
          (sum, item) => sum + Number(item.quantity || 0),
          0
        ),
        total_value: cartItems.reduce(
          (sum, item) => sum + Number(item.subtotal || 0),
          0
        ),
        items: cartItems,
      };

      // ----------------------------------------
      // 4. CUSTOMER RETURN REQUESTS
      // ----------------------------------------

      const returnsResult = await pool.query(
        `SELECT
           rr.id AS return_request_id,
           rr.order_item_id,
           rr.user_id,
           rr.reason,
           rr.status,
           rr.created_at,
           o.id AS order_id,
           p.name AS product_name,
           oi.quantity,
           o.return_deadline,
           o.return_status
         FROM return_requests rr
         LEFT JOIN order_items oi
           ON oi.id = rr.order_item_id
         LEFT JOIN products p
           ON p.id = oi.product_id
         LEFT JOIN orders o
           ON o.id = oi.order_id
         WHERE rr.user_id = $1
         ORDER BY rr.created_at DESC`,
        [userId]
      );

      // ----------------------------------------
      // 5. SEMANTIC PRODUCT RETRIEVAL
      // ----------------------------------------

      let relevantProducts = [];
      let relevantPurchases = [];

      try {
        const embedding = await generateQueryEmbedding(query);
        const vector = `[${embedding.join(",")}]`;

        // Relevant products from the complete catalogue.
        const productResult = await pool.query(
          `SELECT
             id,
             name,
             description,
             price,
             1 - (embedding <=> $1::vector) AS similarity
           FROM products
           WHERE embedding IS NOT NULL
           ORDER BY embedding <=> $1::vector
           LIMIT 8`,
          [vector]
        );

        relevantProducts = productResult.rows;

        // Relevant products from this customer's purchases.
        const purchaseResult = await pool.query(
          `SELECT
             p.id,
             p.name,
             p.description,
             SUM(oi.quantity)::int AS total_quantity,
             SUM(oi.quantity * oi.unit_price) AS total_spent,
             MAX(o.created_at) AS last_purchased_at,
             1 - (p.embedding <=> $2::vector) AS similarity
           FROM orders o
           JOIN order_items oi ON oi.order_id = o.id
           JOIN products p ON p.id = oi.product_id
           WHERE o.user_id = $1
             AND p.embedding IS NOT NULL
           GROUP BY p.id
           ORDER BY p.embedding <=> $2::vector
           LIMIT 8`,
          [userId, vector]
        );

        relevantPurchases = purchaseResult.rows;
      } catch (embeddingError) {
        // Exact SQL-based shopping information can still be used.
        console.error(
          "Semantic retrieval unavailable:",
          embeddingError.message
        );
      }

      // ----------------------------------------
      // 6. CURRENT DATE
      // ----------------------------------------

      const currentDate = new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "full",
      }).format(new Date());

      // ----------------------------------------
      // 7. CONVERSATION HISTORY
      // ----------------------------------------

      const history = Array.isArray(req.body.history)
        ? req.body.history
            .filter(
              (message) =>
                message &&
                ["user", "assistant"].includes(message.role) &&
                typeof message.text === "string"
            )
            .slice(-8)
            .map((message) => ({
              role: message.role,
              text: message.text.slice(0, 1500),
            }))
        : [];

      // ----------------------------------------
      // 8. PREPARE CUSTOMER CONTEXT
      // ----------------------------------------

      const customerContext = {
        current_date: currentDate,
        currency: "INR",
        order_summary: summaryResult.rows[0],
        orders: ordersResult.rows,
        cart: cartSummary,
        return_requests: returnsResult.rows,
        semantically_relevant_catalogue_products: relevantProducts,
        semantically_relevant_purchased_products: relevantPurchases,
      };

      // ----------------------------------------
      // 9. GEMINI AI RESPONSE
      // ----------------------------------------

      const prompt = `
You are SemanticShop's intelligent AI shopping assistant.

Your job is to answer customer questions about their shopping activity,
purchase history, cart, products, delivery, orders and returns.

CURRENT DATE:
${currentDate}

CURRENCY:
Indian Rupees (INR).

CUSTOMER DATA:
${JSON.stringify(customerContext)}

PREVIOUS CONVERSATION:
${JSON.stringify(history)}

CURRENT CUSTOMER QUESTION:
${query}

IMPORTANT RULES:

1. Use the supplied customer data to answer questions.
2. Never invent an order, purchase, product, quantity, price, delivery date,
   tracking number or return request.
3. SQL order and cart information is the source of truth for exact facts.
4. Use semantic product matches to understand product meanings and
   categories, not to invent purchase history.
5. Distinguish between products the customer purchased and products
   that are merely available in the catalogue.
6. For questions about dates, use the order timestamps and current date.
7. For spending, use the supplied order totals.
8. For cart questions, use the current cart information, not old orders.
9. For delivery questions, use the actual order status, expected delivery
   date and tracking history.
10. Never promise a refund or invent a return policy.
11. If a return deadline or return status is unavailable, say so.
12. If the customer asks about information not present in the data,
    clearly explain that you cannot confirm it.
13. Use previous conversation messages to understand follow-up questions,
    but never treat previous AI answers as more reliable than the database.
14. If the customer asks a general question unrelated to shopping,
    politely explain that you are a shopping assistant.
15. Answer in simple, natural and helpful language.
16. Use bullet points when listing multiple orders or products.
17. Do not expose database queries, embeddings, internal implementation
    details or private information belonging to other customers.

Give a direct answer to the customer's current question.
`;

      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: "gemini-3.5-flash-lite",
          contents: prompt,
        })
      );

      const answer =
        typeof response.text === "string" && response.text.trim()
          ? response.text.trim()
          : "Sorry, I couldn't generate an answer. Please try again.";

      return res.json({
        answer,
        context: {
          orders_found: ordersResult.rows.length,
          cart_products: cartItems.length,
          semantic_products_found: relevantProducts.length,
        },
      });
    } catch (error) {
      console.error("Smart AI assistant error:", error);

      return res.status(500).json({
        error: "Failed to answer your shopping question",
      });
    }
  }
);

     

// ============================================
// SEMANTIC SEARCH IN CUSTOMER PURCHASE HISTORY
// ============================================

app.post(
  "/api/orders/semantic-search",
  authenticateToken,
  async (req, res) => {
    try {
      const userId = req.user.userId;
      const query =
        typeof req.body.query === "string"
          ? req.body.query.trim()
          : "";

      if (!query) {
        return res.status(400).json({
          error: "Please provide a search query",
        });
      }

      const embedding = await generateQueryEmbedding(query);
      const vector = `[${embedding.join(",")}]`;

      const result = await pool.query(
        `SELECT
           p.id,
           p.name,
           p.description,
           p.image_url,
           p.price,
           SUM(oi.quantity)::int AS total_quantity,
           MAX(o.created_at) AS last_purchased_at,
           1 - (p.embedding <=> $2::vector) AS similarity
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         JOIN products p ON p.id = oi.product_id
         WHERE o.user_id = $1
           AND p.embedding IS NOT NULL
           AND 1 - (p.embedding <=> $2::vector) >= 0.55
         GROUP BY p.id
         ORDER BY p.embedding <=> $2::vector
         LIMIT 5`,
        [userId, vector]
      );

      return res.json({
        query,
        results: result.rows,
      });
    } catch (error) {
      console.error("Order semantic search error:", error.message);

      return res.status(500).json({
        error: "Failed to search purchase history",
      });
    }
  }
);
// ============================================
// ADMIN AUTHORIZATION MIDDLEWARE
// ============================================

async function requireAdmin(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT role FROM users WHERE id = $1`,
      [req.user.userId]
    );

    if (result.rowCount === 0 || result.rows[0].role !== "admin") {
      return res.status(403).json({
        error: "Admin access required",
      });
    }

    next();
  } catch (error) {
    console.error("Admin authorization error:", error.message);

    return res.status(500).json({
      error: "Could not verify admin permissions",
    });
  }
}

// ============================================
// GET USER CART
// ============================================

app.get("/api/cart", authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;

    const result = await pool.query(
      `SELECT
         ci.id AS cart_item_id,
         ci.product_id,
         ci.quantity,
         p.name,
         p.description,
         p.image_url,
         p.price,
         (ci.quantity * p.price) AS subtotal
       FROM cart_items ci
       JOIN carts c ON c.id = ci.cart_id
       JOIN products p ON p.id = ci.product_id
       WHERE c.user_id = $1
       ORDER BY ci.id DESC`,
      [userId]
    );

    return res.json({
      items: result.rows,
    });
  } catch (error) {
    console.error("Fetch cart error:", error.message);

    return res.status(500).json({
      error: "Failed to fetch cart",
    });
  }
});

// ============================================
// ADD ITEM TO CART
// ============================================

app.post("/api/cart/items", authenticateToken, async (req, res) => {
  const client = await pool.connect();

  try {
    const userId = req.user.userId;
    const productId = Number(req.body.productId);
    const quantity = Number(req.body.quantity || 1);

    if (
      !Number.isInteger(productId) ||
      productId <= 0 ||
      !Number.isInteger(quantity) ||
      quantity <= 0
    ) {
      return res.status(400).json({
        error: "Valid product ID and quantity are required",
      });
    }

    await client.query("BEGIN");

    let cartResult = await client.query(
      `SELECT id
       FROM carts
       WHERE user_id = $1
       FOR UPDATE`,
      [userId]
    );

    let cartId;

    if (cartResult.rows.length === 0) {
      const newCart = await client.query(
        `INSERT INTO carts (user_id)
         VALUES ($1)
         RETURNING id`,
        [userId]
      );

      cartId = newCart.rows[0].id;
    } else {
      cartId = cartResult.rows[0].id;
    }

    const productResult = await client.query(
      `SELECT id, price
       FROM products
       WHERE id = $1`,
      [productId]
    );

    if (productResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        error: "Product not found",
      });
    }

    const existingItem = await client.query(
      `SELECT id, quantity
       FROM cart_items
       WHERE cart_id = $1
         AND product_id = $2`,
      [cartId, productId]
    );

    let itemResult;

    if (existingItem.rows.length > 0) {
      itemResult = await client.query(
        `UPDATE cart_items
         SET quantity = quantity + $1
         WHERE id = $2
         RETURNING *`,
        [quantity, existingItem.rows[0].id]
      );
    } else {
      itemResult = await client.query(
        `INSERT INTO cart_items (cart_id, product_id, quantity)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [cartId, productId, quantity]
      );
    }

    await client.query("COMMIT");

    return res.status(201).json({
      message: "Item added to cart",
      item: itemResult.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Add to cart error:", error.message);

    return res.status(500).json({
      error: "Failed to add item to cart",
    });
  } finally {
    client.release();
  }
});

// ============================================
// UPDATE CART ITEM QUANTITY
// ============================================

app.patch("/api/cart/items/:id", authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const cartItemId = Number(req.params.id);
    const { quantity } = req.body;

    if (
      !Number.isInteger(cartItemId) ||
      cartItemId < 1 ||
      !Number.isInteger(quantity) ||
      quantity < 1
    ) {
      return res.status(400).json({
        error: "Valid cart item ID and positive quantity are required",
      });
    }

    const result = await pool.query(
      `UPDATE cart_items ci
       SET quantity = $1
       FROM carts c
       WHERE ci.id = $2
         AND ci.cart_id = c.id
         AND c.user_id = $3
       RETURNING ci.*`,
      [quantity, cartItemId, userId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        error: "Cart item not found",
      });
    }

    return res.json({
      message: "Cart quantity updated",
      item: result.rows[0],
    });
  } catch (error) {
    console.error("Update cart error:", error.message);

    return res.status(500).json({
      error: "Failed to update cart",
    });
  }
});

// ============================================
// REMOVE PRODUCT FROM CART
// ============================================

app.delete("/api/cart/items/:id", authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const cartItemId = Number(req.params.id);

    if (!Number.isInteger(cartItemId) || cartItemId < 1) {
      return res.status(400).json({
        error: "Invalid cart item ID",
      });
    }

    const result = await pool.query(
      `DELETE FROM cart_items ci
       USING carts c
       WHERE ci.id = $1
         AND ci.cart_id = c.id
         AND c.user_id = $2
       RETURNING ci.id`,
      [cartItemId, userId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        error: "Cart item not found",
      });
    }

    return res.json({
      message: "Product removed from cart",
    });
  } catch (error) {
    console.error("Delete cart item error:", error.message);

    return res.status(500).json({
      error: "Failed to remove product from cart",
    });
  }
});

// ============================================
// PLACE ORDER FROM CART
// ============================================

// ============================================
// PLACE ORDER FROM CART
// ============================================

app.post("/api/orders", authenticateToken, async (req, res) => {
  const userId = req.user.userId;
  const { shippingAddress } = req.body;

  if (
    typeof shippingAddress !== "string" ||
    shippingAddress.trim().length < 5
  ) {
    return res.status(400).json({
      error: "Please provide a valid shipping address",
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Find customer's cart
    const cartResult = await client.query(
      `SELECT id
       FROM carts
       WHERE user_id = $1
       FOR UPDATE`,
      [userId]
    );

    if (cartResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        error: "Your cart is empty",
      });
    }

    const cartId = cartResult.rows[0].id;

    // Get cart products
    const itemsResult = await client.query(
      `SELECT
         ci.product_id,
         ci.quantity,
         p.name,
         p.price
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id
       WHERE ci.cart_id = $1
       FOR UPDATE OF ci`,
      [cartId]
    );

    if (itemsResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        error: "Your cart is empty",
      });
    }

    const items = itemsResult.rows;

    // Calculate total amount
    const totalAmount = items.reduce(
      (total, item) =>
        total + Number(item.price) * Number(item.quantity),
      0
    );

    // Generate tracking number
    const trackingNumber =
      `SS-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

    // Create order with delivery information
    const orderResult = await client.query(
      `INSERT INTO orders (
         user_id,
         status,
         total_amount,
         shipping_address,
         expected_delivery_date,
         tracking_number,
         courier_name,
         return_window_days
       )
       VALUES (
         $1,
         'placed',
         $2,
         $3,
         CURRENT_DATE + INTERVAL '5 days',
         $4,
         'SemanticShop Delivery',
         7
       )
       RETURNING *`,
      [
        userId,
        totalAmount.toFixed(2),
        shippingAddress.trim(),
        trackingNumber,
      ]
    );

    const order = orderResult.rows[0];

    // Save individual order items
    for (const item of items) {
      await client.query(
        `INSERT INTO order_items (
           order_id,
           product_id,
           quantity,
           unit_price
         )
         VALUES ($1, $2, $3, $4)`,
        [
          order.id,
          item.product_id,
          item.quantity,
          item.price,
        ]
      );
    }

    // Save first tracking history entry
    await client.query(
      `INSERT INTO order_status_history (
         order_id,
         status,
         description
       )
       VALUES ($1, $2, $3)`,
      [
        order.id,
        "placed",
        "Order successfully placed",
      ]
    );

    // Empty customer's cart
    await client.query(
      `DELETE FROM cart_items
       WHERE cart_id = $1`,
      [cartId]
    );

    await client.query("COMMIT");

    return res.status(201).json({
      message: "Order placed successfully",

      order: {
        ...order,
        total_amount: Number(order.total_amount),
      },

      items: items.map((item) => ({
        product_id: item.product_id,
        name: item.name,
        quantity: item.quantity,
        unit_price: Number(item.price),
        subtotal:
          Number(item.price) * Number(item.quantity),
      })),
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Place order error:", error.message);

    return res.status(500).json({
      error: "Failed to place order",
    });
  } finally {
    client.release();
  }
});
// ============================================
// ADMIN: UPDATE ORDER STATUS
// ============================================

app.patch(
  "/api/orders/:id/status",
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    const orderId = Number(req.params.id);
    const { status } = req.body;

    const validStatuses = [
      "placed",
      "confirmed",
      "shipped",
      "out_for_delivery",
      "delivered",
      "cancelled",
    ];

    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({
        error: "Invalid order ID",
      });
    }

    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        error: "Invalid order status",
      });
    }

    // Define which status changes are allowed.
    const allowedTransitions = {
      placed: ["confirmed", "cancelled"],
      confirmed: ["shipped", "cancelled"],
      shipped: ["out_for_delivery"],
      out_for_delivery: ["delivered"],
      delivered: [],
      cancelled: [],
    };

    const statusDescriptions = {
      confirmed: "Order has been confirmed",
      shipped: "Order has been shipped",
      out_for_delivery: "Order is out for delivery",
      delivered: "Order has been successfully delivered",
      cancelled: "Order has been cancelled",
    };

    const client = await pool.connect();
    let transactionStarted = false;

    try {
      await client.query("BEGIN");
      transactionStarted = true;

      // Lock the order while its status is being updated.
      const orderResult = await client.query(
        `SELECT id, status
         FROM orders
         WHERE id = $1
         FOR UPDATE`,
        [orderId]
      );

      if (orderResult.rowCount === 0) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(404).json({
          error: "Order not found",
        });
      }

      const currentStatus = orderResult.rows[0].status;

      if (!allowedTransitions[currentStatus]?.includes(status)) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(400).json({
          error: `Cannot change order status from ${currentStatus} to ${status}`,
        });
      }

      // Update the order.
 const updatedOrder = await client.query(
  `UPDATE orders
   SET
     status = $1::varchar(30),
     delivered_at = CASE
       WHEN $1::varchar(30) = 'delivered'
       THEN COALESCE(delivered_at, NOW())
       ELSE delivered_at
     END
   WHERE id = $2::integer
   RETURNING id, user_id, status, delivered_at`,
  [status, orderId]
);

      // Record the status change in tracking history.
      await client.query(
        `INSERT INTO order_status_history
          (order_id, status, description)
         VALUES ($1, $2, $3)`,
        [orderId, status, statusDescriptions[status]]
      );

      await client.query("COMMIT");
      transactionStarted = false;

      return res.json({
        message: "Order status updated successfully",
        order: updatedOrder.rows[0],
      });
    } catch (error) {
      if (transactionStarted) {
        await client.query("ROLLBACK");
      }

      console.error("Update order status error:", error.message);

      return res.status(500).json({
        error: "Failed to update order status",
      });
    } finally {
      client.release();
    }
  }
);
// ============================================
// ADMIN: GET ALL CUSTOMERS' ORDERS
// ============================================

app.get(
  "/api/admin/orders",
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT
            o.id,
            o.user_id,
            u.name AS customer_name,
            u.email AS customer_email,
            o.status,
            o.total_amount,
            o.shipping_address,
            o.created_at,
            o.expected_delivery_date,
            o.delivered_at,
            o.tracking_number,
            o.courier_name,
            o.return_window_days,
            o.return_deadline,
            o.return_status,
            (
              SELECT COALESCE(
                json_agg(
                  json_build_object(
                    'product_id', oi.product_id,
                    'name', p.name,
                    'quantity', oi.quantity,
                    'unit_price', oi.unit_price
                  )
                ),
                '[]'::json
              )
              FROM order_items oi
              LEFT JOIN products p ON p.id = oi.product_id
              WHERE oi.order_id = o.id
            ) AS items,
            (
              SELECT COALESCE(
                json_agg(
                  json_build_object(
                    'status', h.status,
                    'description', h.description,
                    'updated_at', h.updated_at
                  )
                  ORDER BY h.updated_at ASC
                ),
                '[]'::json
              )
              FROM order_status_history h
              WHERE h.order_id = o.id
            ) AS tracking_history
         FROM orders o
         JOIN users u ON u.id = o.user_id
         ORDER BY o.created_at DESC`
      );

      return res.json({
        orders: result.rows,
      });
    } catch (error) {
      console.error("Admin fetch orders error:", error.message);

      return res.status(500).json({
        error: "Failed to fetch all orders",
      });
    }
  }
);

// ============================================
// ADMIN: GET ALL REGISTERED USERS
// ============================================

app.get(
  "/api/admin/users",
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT
            id,
            name,
            email,
            role,
            created_at
         FROM users
         ORDER BY created_at DESC`
      );

      return res.json({
        users: result.rows,
      });
    } catch (error) {
      console.error("Admin fetch users error:", error.message);

      return res.status(500).json({
        error: "Failed to fetch all users",
      });
    }
  }
);
// ============================================
// GET LOGGED-IN CUSTOMER'S ORDERS
// ============================================

app.get("/api/orders", authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;

    const result = await pool.query(
      `SELECT
          o.id,
          o.status,
          o.total_amount,
          o.shipping_address,
          o.created_at,
          o.expected_delivery_date,
          o.delivered_at,
          o.tracking_number,
          o.courier_name,
          o.return_window_days,
          o.return_deadline,
          o.return_status,
          (
            SELECT COALESCE(
              json_agg(
                json_build_object(
                  'product_id', oi.product_id,
                  'name', p.name,
                  'quantity', oi.quantity,
                  'unit_price', oi.unit_price
                )
              ),
              '[]'::json
            )
            FROM order_items oi
            LEFT JOIN products p ON p.id = oi.product_id
            WHERE oi.order_id = o.id
          ) AS items,
          (
            SELECT COALESCE(
              json_agg(
                json_build_object(
                  'status', h.status,
                  'description', h.description,
                  'updated_at', h.updated_at
                )
                ORDER BY h.updated_at ASC
              ),
              '[]'::json
            )
            FROM order_status_history h
            WHERE h.order_id = o.id
          ) AS tracking_history
       FROM orders o
       WHERE o.user_id = $1
       ORDER BY o.created_at DESC`,
      [userId]
    );

    return res.json({ orders: result.rows });
  } catch (error) {
    console.error("Fetch orders error:", error.message);

    return res.status(500).json({
      error: "Failed to fetch orders",
    });
  }
});

// ============================================
// AI CUSTOMER SUPPORT CHAT
// ============================================

app.post("/api/support/chat", authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;

    const message =
      typeof req.body.message === "string"
        ? req.body.message.trim()
        : "";

    if (!message) {
      return res.status(400).json({
        error: "Please enter a message",
      });
    }

    if (message.length > 2000) {
      return res.status(400).json({
        error: "Message must be 2000 characters or fewer",
      });
    }

    // Get only this logged-in customer's orders.
    const ordersResult = await pool.query(
      `SELECT
         o.id,
         o.status,
         o.total_amount,
         o.created_at,
         COALESCE(
           json_agg(
             json_build_object(
               'name', p.name,
               'quantity', oi.quantity,
               'unit_price', oi.unit_price
             )
           ) FILTER (WHERE oi.id IS NOT NULL),
           '[]'::json
         ) AS items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       LEFT JOIN products p ON p.id = oi.product_id
       WHERE o.user_id = $1
       GROUP BY o.id
       ORDER BY o.created_at DESC
       LIMIT 10`,
      [userId]
    );

    // Fetch product information from the database.
    const productsResult = await pool.query(
      `SELECT id, name, description, price
       FROM products
       ORDER BY id
       LIMIT 50`
    );

    const prompt = `
You are SemanticShop's customer support assistant.

Instructions:

- Be polite, clear, and concise.
- Use the supplied order data only for this customer's orders.
- Use the supplied product data for product information.
- Never invent orders, prices, delivery dates, refunds, or policies.
- Do not claim an order has shipped unless its database status says so.
- The database does not define a return/refund policy.
- Do not invent a return window or promise a refund.
- If information is unavailable, explain that you cannot confirm it.
- Currency is Indian Rupees (INR).

Customer's recent orders:

${JSON.stringify(ordersResult.rows)}

Available products:

${JSON.stringify(productsResult.rows)}

Customer message:

${message}
`;

    const response = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: prompt,
    });

    const answer =
      typeof response.text === "string" && response.text.trim()
        ? response.text.trim()
        : "Sorry, I couldn't generate an answer right now. Please try again.";

    return res.json({
      answer,
    });
  } catch (error) {
    console.error("Support chat error:", error.message);

    return res.status(500).json({
      error: "Customer support is temporarily unavailable",
    });
  }
});

// ============================================
// START SERVER
// ============================================

const PORT = process.env.PORT || 5050;

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});





