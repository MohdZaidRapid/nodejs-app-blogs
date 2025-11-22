// server.js
const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const path = require("path");
const cors = require("cors");
const fs = require("fs");
const app = express();
const PORT = 3000;

// Ensure 'uploads' folder exists
const uploadDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);

// Middleware
app.use(express.urlencoded({ extended: true }));
app.use(cors());
app.use("/uploads", express.static(uploadDir));
app.use(express.static("public"));
app.use(express.json());
app.set("view engine", "ejs");

// DB connection
mongoose.connect("mongodb://127.0.0.1:27017/blogApp", {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});

// Multer setup
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads/"),
  filename: (req, file, cb) =>
    cb(null, Date.now() + path.extname(file.originalname)),
});
const upload = multer({ storage });

// Models
const User = mongoose.model(
  "User",
  new mongoose.Schema({
    email: String,
    password: String,
    profileImage: String,
  })
);

const Blog = mongoose.model(
  "Blog",
  new mongoose.Schema({
    title: String,
    image: String,
    description: String,
    createdBy: String,
  })
);

const Comment = mongoose.model(
  "Comment",
  new mongoose.Schema({
    blogId: mongoose.Schema.Types.ObjectId,
    userEmail: String,
    content: String,
    parentId: mongoose.Schema.Types.ObjectId,
  })
);

// Routes
app.get("/signup", (req, res) => res.render("signup"));

app.post("/signup", upload.single("profileImage"), async (req, res) => {
  const { email, password } = req.body;
  const hashedPassword = await bcrypt.hash(password, 10);
  const profileImage = req.file ? req.file.filename : null;
  const newUser = new User({ email, password: hashedPassword, profileImage });
  await newUser.save();
  res.redirect("/login");
});

app.get("/login", (req, res) => res.render("login"));

app.post("/login", async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email });
  if (!user) return res.redirect("/login");
  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) return res.redirect("/login");
  const token = jwt.sign({ email }, "secret", { expiresIn: "1h" });
  res.redirect(`/dashboard?token=${token}`);
});

app.get("/dashboard", async (req, res) => {
  const token = req.query.token;
  if (!token) return res.redirect("/login");
  try {
    const { email } = jwt.verify(token, "secret");
    const user = await User.findOne({ email });
    const blogs = await Blog.find({ createdBy: email });
    res.render("dashboard", {
      email,
      profileImage: `/uploads/${user.profileImage}`,
      blogs,
      token,
    });
  } catch {
    res.redirect("/login");
  }
});

app.get("/blogs/new", (req, res) => {
  const token = req.query.token;
  if (!token) return res.redirect("/login");

  try {
    const { email } = jwt.verify(token, "secret");
    res.render("newBlog", { token, email });
  } catch (err) {
    console.error("Invalid token:", err.message);
    res.redirect("/login");
  }
});

app.post("/blogs", upload.single("image"), async (req, res) => {
  const { title, description, createdBy, token } = req.body;
  const image = req.file ? req.file.filename : null;
  const newBlog = new Blog({ title, image, description, createdBy });
  await newBlog.save();
  res.redirect(`/dashboard?token=${token}`);
});

app.get("/blogs/:id/edit", async (req, res) => {
  const blog = await Blog.findById(req.params.id);
  res.render("editBlog", {
    blog,
    token: req.query.token,
  });
});

app.post("/blogs/:id", upload.single("image"), async (req, res) => {
  const { title, description, token } = req.body;
  const updateData = { title, description };
  if (req.file) updateData.image = req.file.filename;
  await Blog.findByIdAndUpdate(req.params.id, updateData);
  res.redirect(`/dashboard?token=${token}`);
});

app.get("/blogs/:id/delete", async (req, res) => {
  await Blog.findByIdAndDelete(req.params.id);
  res.redirect(`/dashboard?token=${req.query.token}`);
});

app.get("/blogs/:id", async (req, res) => {
  const token = req.query.token;
  if (!token) return res.redirect("/login");

  try {
    const { email } = jwt.verify(token, "secret");
    const blog = await Blog.findById(req.params.id);
    const comments = await Comment.find({ blogId: blog._id });
    console.log(blog.image);
    res.render("blogDetail", {
      blog: {
        ...blog.toObject(),
        image: `/uploads/${blog.image}`,
      },
      comments,
      email,
      token,
    });
  } catch (err) {
    console.error("Token error:", err);
    res.redirect("/login");
  }
});

// Commenting system
app.post("/comments", async (req, res) => {
  const { blogId, userEmail, content, token } = req.body;
  const newComment = new Comment({ blogId, userEmail, content });
  await newComment.save();
  res.redirect(`/blogs/${blogId}?token=${token}`);
});

// Start server
app.listen(PORT, () =>
  console.log(`🚀 Server running at http://localhost:${PORT}`)
);
