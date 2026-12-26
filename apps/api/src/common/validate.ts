import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { z } from 'zod';

/** Options for @Body, @Param or @Query that check the value against a schema and answer 400 if it fails. */
export function validate(schema: z.ZodType) {
  return { schema, pipes: [StandardSchemaValidationPipe] };
}
