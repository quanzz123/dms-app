import { z } from 'zod';

export const returnRequestCreateSchema = z.object({
  type: z.enum(['return', 'warranty']),
  content: z.string().trim().min(1, 'Vui lòng nhập nội dung yêu cầu.'),
});

export type ReturnRequestCreateFormValues = z.infer<typeof returnRequestCreateSchema>;

export const returnRequestEditSchema = z.object({
  content: z.string().trim().min(1, 'Vui lòng nhập nội dung yêu cầu.'),
});

export type ReturnRequestEditFormValues = z.infer<typeof returnRequestEditSchema>;
