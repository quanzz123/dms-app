import { z } from 'zod';

export const customerCreateSchema = z.object({
  fullName: z.string().trim().min(1, 'Vui lòng nhập họ và tên.'),
  phoneNumber: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập số điện thoại.')
    .regex(/^[0-9+\s.-]{8,15}$/, 'Số điện thoại không hợp lệ.'),
  birthDate: z.string().trim().min(1, 'Vui lòng chọn ngày sinh.'),
  gender: z.enum(['male', 'female']),
  address: z.string().trim().min(1, 'Vui lòng nhập địa chỉ.'),
  customerType: z.enum(['individual', 'company']),
  taxCode: z.string().trim().optional(),
  note: z.string().trim().optional(),
});

export type CustomerCreateFormValues = z.infer<typeof customerCreateSchema>;

export const customerNoteSchema = z.object({
  content: z.string().trim().min(1, 'Vui lòng nhập nội dung ghi chú.'),
  pin: z.boolean(),
});

export type CustomerNoteFormValues = z.infer<typeof customerNoteSchema>;
