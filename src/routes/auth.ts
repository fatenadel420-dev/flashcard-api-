
import { Router } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { eq } from "drizzle-orm";

import { db } from "../db/index.ts";
import { users } from "../db/schema.ts";

import { validate } from "../middlewares/validate.ts";
import {
  authenticate,
  type AuthRequest,
} from "../middlewares/auth.ts";

import {
  registerSchema,
  loginSchema,
} from "../schemas/auth.schema.ts";

const router = Router();

// Generate JWT Token
function generateToken(userId: number) {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }

  return jwt.sign({ userId }, secret, {
    expiresIn: "1d",
  });
}

router.post(
  "/register",
  validate(registerSchema),
  async (req, res) => {
    try {
      const { email, password } = req.body;

      // Check if email already exists
      const existingUser = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);

      if (existingUser.length > 0) {
        return res.status(409).json({
          error: "Email already exists",
        });
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(password, 12);

      // Create user
      const [newUser] = await db
        .insert(users)
        .values({
          email,
          password: hashedPassword,
        })
        .returning({
          id: users.id,
          email: users.email,
          createdAt: users.createdAt,
        });

      if (!newUser) {
        return res.status(500).json({
          error: "Failed to create user",
        });
      }

      const token = generateToken(newUser.id);

      return res.status(201).json({
        message: "Account created successfully",
        user: {
          ...newUser,
          createdAt: newUser.createdAt.toISOString(),
        },
        token,
      });
    } catch (error) {
      console.error("Register error:", error);

      return res.status(500).json({
        error: "Internal server error",
      });
    }
  },
);

router.post(
  "/login",
  validate(loginSchema),
  async (req, res) => {
    try {
      const { email, password } = req.body;

      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);

      if (!user) {
        return res.status(401).json({
          error: "Invalid email or password",
        });
      }

      // Compare password
      const isPasswordValid = await bcrypt.compare(
        password,
        user.password,
      );

      if (!isPasswordValid) {
        return res.status(401).json({
          error: "Invalid email or password",
        });
      }

      const token = generateToken(user.id);

      return res.status(200).json({
        message: "Login successful",
        user: {
          id: user.id,
          email: user.email,
          createdAt: user.createdAt.toISOString(),
        },
        token,
      });
    } catch (error) {
      console.error("Login error:", error);

      return res.status(500).json({
        error: "Internal server error",
      });
    }
  },
);

router.get(
  "/me",
  authenticate,
  async (req, res) => {
    try {
      const authReq = req as AuthRequest;

      const [user] = await db
        .select({
          id: users.id,
          email: users.email,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.id, authReq.userId!))
        .limit(1);

      if (!user) {
        return res.status(404).json({
          error: "User not found",
        });
      }

      return res.status(200).json({
        user: {
          ...user,
          createdAt: user.createdAt.toISOString(),
        },
      });
    } catch (error) {
      console.error("Get user error:", error);

      return res.status(500).json({
        error: "Internal server error",
      });
    }
  },
);

router.post("/logout", authenticate, (_req, res) => {
  return res.status(200).json({
    message: "Logout successful",
  });
});

export default router;
