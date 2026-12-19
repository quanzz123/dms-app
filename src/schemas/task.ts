import { z } from 'zod';

export const taskCompleteSchema = z.object({
  note: z.string().trim().min(1, 'Vui lòng nhập ghi chú kết quả.'),
});

export type TaskCompleteFormValues = z.infer<typeof taskCompleteSchema>;

export const taskExplainSchema = z.object({
  reasonCode: z.string().min(1, 'Vui lòng chọn lý do.'),
  content: z.string().trim().min(1, 'Vui lòng nhập nội dung giải trình.'),
});

export type TaskExplainFormValues = z.infer<typeof taskExplainSchema>;
