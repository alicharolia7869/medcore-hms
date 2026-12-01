import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  try {
    return await bootstrapInner();
  } catch (error) {
    console.error('bootstrap failed:', error);
    process.exit(1);
  }
}

async function bootstrapInner() {
  const app = await NestFactory.create(AppModule, {
    rawBody: true,
    logger: ['error', 'warn', 'log'],
  });
  const config = app.get(ConfigService);
  const logger = new Logger('Bootstrap');

  const httpAdapter = app.getHttpAdapter().getInstance();
  httpAdapter.set('trust proxy', 1);
  logger.log('bootstrap: trust proxy set');

  app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }));
  logger.log('bootstrap: helmet ok');
  app.use(cookieParser());
  logger.log('bootstrap: cookie parser ok');

  const origins = [
    ...(config.get<string>('CORS_ORIGINS') || '').split(','),
    config.get<string>('APP_URL') || '',
  ]
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean);
  app.enableCors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      if (!origin || origins.includes(origin.replace(/\/$/, ''))) return callback(null, true);
      return callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'stripe-signature', 'x-razorpay-signature'],
    exposedHeaders: ['Content-Disposition'],
    maxAge: 3600,
  });
  logger.log('bootstrap: cors ok');

  app.setGlobalPrefix('api/v1');
  logger.log('bootstrap: global prefix set');
  logger.log('bootstrap: global pipes ok');
  app.useGlobalFilters(new AllExceptionsFilter());
  logger.log('bootstrap: global filters ok');

  const swaggerConfig = new DocumentBuilder()
    .setTitle('MedCore HMS API')
    .setDescription(
      'Multi-tenant Hospital Management SaaS API. Authenticate with `POST /api/v1/auth/login` and send the returned access token as a Bearer token.',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .addServer('http://localhost:4000', 'Local development')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  logger.log('bootstrap: swagger doc created');
  SwaggerModule.setup('docs', app, document, {
    swaggerOptions: { persistAuthorization: true },
  });
  logger.log('bootstrap: swagger ready');

  app.enableShutdownHooks();

  const port = config.get<number>('PORT') || 4000;
  logger.log(`bootstrap: listening on ${port}`);
  await app.listen(port, '0.0.0.0');
  logger.log(`MedCore API listening on http://localhost:${port}/api/v1`);
  logger.log(`Swagger docs at http://localhost:${port}/docs`);
  if (process.env.NODE_ENV !== 'production') {
    logger.warn('Development mode: use the demo credentials file, never real patient data.');
  }
}

void bootstrap();
