import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { ZodError, ZodType } from 'zod';

/**
 * Validates and (when needed) transforms request payloads with Zod.
 * Validation happens on the server even if the client already validated.
 */
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema: ZodType) {}

  transform(value: unknown) {
    try {
      return this.schema.parse(value ?? {});
    } catch (error) {
      if (error instanceof ZodError) {
        const errors = error.issues.map((issue) => ({
          path: issue.path.join('.') || '(body)',
          message: issue.message,
        }));
        throw new BadRequestException({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: errors[0]?.message ? `${errors[0].path}: ${errors[0].message}` : 'Validation failed',
          errors,
        });
      }
      throw error;
    }
  }
}
