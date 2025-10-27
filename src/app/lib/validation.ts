import { z } from "zod";

export const registerCustomerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  phone: z.string().optional().nullable(),
});

export const registerVendorSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  storeName: z.string().min(2),
  phone: z.string().optional().nullable(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const productCreateSchema = z.object({
  title: z.string().min(2),
  price: z.number().positive(),
  brand: z.string().optional(),
  model: z.string().optional(),
  images: z.array(z.string().url()).default([]),
  categoryId: z.string().optional(),
  subCategoryId: z.string().optional(),
  status: z.string().optional(),
});
