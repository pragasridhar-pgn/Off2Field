import { z } from "zod";
import { ALL_USER_ROLES } from "../constants/roles";

export const registerUserSchema = z.object({
  phone: z.string().min(10, "Valid 10-digit mobile number is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  name: z.string().min(1, "Name is required").max(120),
  email: z.string().email("Invalid email").optional(),
  role: z.enum(ALL_USER_ROLES as unknown as [string, ...string[]]).optional(),
  employeeId: z.string().max(64).optional(),
  department: z.string().max(160).optional(),
  siteName: z.string().max(160).optional(),
});

export const loginSchema = z.object({
  phone: z.string().min(10, "Valid mobile number is required").optional(),
  email: z.string().email("Valid email is required").optional(),
  password: z.string().min(1, "Password is required"),
}).refine((data) => Boolean(data.phone || data.email), {
  message: "Either phone or email is required",
});

export const updateUserRoleSchema = z.object({
  role: z.enum(ALL_USER_ROLES as unknown as [string, ...string[]]),
});
