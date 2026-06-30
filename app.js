const express = require('express');
const pool = require('./db'); // Connects to the PostgreSQL Pool
const app = express();
const PORT = process.env.PORT || 3000;

// Automatically build tables when they don't exist in the cloud DB
async function initDb() {
    try {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS users (
                user_id VARCHAR(255) PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                password VARCHAR(255) NOT NULL
            );
        `);
        
        await pool.query(`
            CREATE TABLE IF NOT EXISTS blogs (
                blog_id SERIAL PRIMARY KEY,
                creator_name VARCHAR(255) NOT NULL,
                creator_user_id VARCHAR(255) NOT NULL,
                title VARCHAR(255) NOT NULL,
                body TEXT NOT NULL,
                date_created TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (creator_user_id) REFERENCES users(user_id)
            );
        `);
        console.log("Database tables verified/created successfully.");
    } catch (err) {
        console.error("Error initializing database tables:", err.message);
    }
}
initDb();

let currentUser = null; // Tracks the currently signed in user

app.set('view engine', 'ejs');
app.use(express.static('public')); // Serves static files from the public folder
app.use(express.urlencoded({ extended: true })); // Parses incoming form data

// Main Homepage Feed
app.get('/', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM blogs ORDER BY date_created DESC;');
        res.render('index', { blogs: result.rows, currentUser: currentUser });
    } catch (err) {
        console.error(err.message);
        res.status(500).send("Server Error");
    }
});

// Display Signup Form
app.get('/signup', (req, res) => {
    res.render('signup');
});

// Display Sign-In Form
app.get('/signin', (req, res) => {
    res.render('signin');
});

// Log out Route
app.get('/logout', (req, res) => {
    currentUser = null;
    res.redirect('/');
});

// Handle Signup Form Submission
app.post('/signup', async (req, res) => {
    const { user_id, name, password } = req.body;
    try {
        const checkUser = await pool.query('SELECT * FROM users WHERE user_id = $1', [user_id]);
        if (checkUser.rows.length > 0) {
            return res.render('signup', { error: 'User ID is already taken. Try another.' });
        }

        await pool.query(
            'INSERT INTO users (user_id, name, password) VALUES ($1, $2, $3)', 
            [user_id, name, password]
        );
        res.redirect('/signin');
    } catch (err) {
        console.error(err.message);
        res.status(500).send("Server Error during Signup");
    }
});

// Handle Sign-In Form Submission
app.post('/signin', async (req, res) => {
    const { user_id, password } = req.body;
    try {
        const result = await pool.query(
            'SELECT * FROM users WHERE user_id = $1 AND password = $2', 
            [user_id, password]
        );

        if (result.rows.length === 0) {
            return res.render('signin', { error: 'Incorrect User ID or Password.' });
        }

        currentUser = {
            user_id: result.rows[0].user_id,
            name: result.rows[0].name
        };

        res.redirect('/');
    } catch (err) {
        console.error(err.message);
        res.status(500).send("Server Error during Sign-in");
    }
});

// Handle New Post Submission
app.post('/posts', async (req, res) => {
    // Check if a user is actually logged in before allowing insertion
    if (!currentUser) {
        return res.status(403).send("You must be logged in to create a post.");
    }

    const { title, body } = req.body;
    try {
        await pool.query(
            'INSERT INTO blogs (creator_name, creator_user_id, title, body) VALUES ($1, $2, $3, $4)',
            [currentUser.name, currentUser.user_id, title, body]
        );
        res.redirect('/'); // Refresh the page to show the new post
    } catch (err) {
        console.error(err.message);
        res.status(500).send("Server Error during post creation");
    }
});

// Handle Post Editing (Update)
app.post('/posts/edit/:id', async (req, res) => {
    if (!currentUser) {
        return res.status(403).send("Unauthorized: You must be logged in.");
    }

    const blogId = req.params.id;
    const { title, body } = req.body;

    try {
        // SQL UPDATE enforces that the blog_id must match the active logged-in user_id
        const result = await pool.query(
            'UPDATE blogs SET title = $1, body = $2 WHERE blog_id = $3 AND creator_user_id = $4',
            [title, body, blogId, currentUser.user_id]
        );

        res.redirect('/');
    } catch (err) {
        console.error(err.message);
        res.status(500).send("Server Error during post modification");
    }
});

// Handle Post Deletion (Delete)
app.post('/posts/delete/:id', async (req, res) => {
    if (!currentUser) {
        return res.status(403).send("Unauthorized: You must be logged in.");
    }

    const blogId = req.params.id;

    try {
        // SQL DELETE enforces ownership matching criteria natively
        await pool.query(
            'DELETE FROM blogs WHERE blog_id = $1 AND creator_user_id = $2',
            [blogId, currentUser.user_id]
        );

        res.redirect('/');
    } catch (err) {
        console.error(err.message);
        res.status(500).send("Server Error during post deletion");
    }
});

// Start Server
app.listen(PORT, () => {
    console.log(`Server is running locally on http://localhost:${PORT}`);
});