import { z } from "zod";

export const folderIdSchema = z.string().min(1).max(1500).refine((value) => !value.includes("/") && value !== "." && value !== "..");
