import {
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { Response } from 'express';
import { extname } from 'node:path';
import { CurrentUser, Roles } from '../common/decorators';
import { AuthUser } from '../common/types';
import { FilesService } from './files.service';

const MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

@ApiTags('Files')
@ApiBearerAuth()
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  private hospitalOf(user: AuthUser, requested: string) {
    if (user.role === Role.SUPER_ADMIN) return requested;
    if (!user.hospitalId || user.hospitalId !== requested) {
      throw new ForbiddenException('Cross-hospital file access is not permitted');
    }
    return requested;
  }

  @Post('upload')
  @Roles(
    Role.SUPER_ADMIN,
    Role.HOSPITAL_ADMIN,
    Role.DOCTOR,
    Role.NURSE,
    Role.RECEPTIONIST,
    Role.LAB_TECHNICIAN,
    Role.PHARMACIST,
    Role.PATIENT,
  )
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  upload(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: { buffer: Buffer; originalname: string; mimetype: string; size: number },
  ) {
    if (!user.hospitalId) throw new ForbiddenException('No hospital context for uploads');
    return this.files.save(file, user.hospitalId);
  }

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  list(@CurrentUser() user: AuthUser) {
    if (!user.hospitalId) throw new ForbiddenException('No hospital context');
    return this.files.list(user.hospitalId);
  }

  @Get(':hospitalId/:fileName')
  @Roles(
    Role.SUPER_ADMIN,
    Role.HOSPITAL_ADMIN,
    Role.DOCTOR,
    Role.NURSE,
    Role.RECEPTIONIST,
    Role.LAB_TECHNICIAN,
    Role.PHARMACIST,
    Role.PATIENT,
  )
  download(
    @CurrentUser() user: AuthUser,
    @Param('hospitalId') hospitalId: string,
    @Param('fileName') fileName: string,
    @Res() res: Response,
  ) {
    this.hospitalOf(user, hospitalId);
    const path = this.files.resolveSafe(hospitalId, fileName);
    const type = MIME_BY_EXT[extname(fileName).toLowerCase()] ?? 'application/octet-stream';
    res.setHeader('Content-Type', type);
    res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    this.files.stream(path).pipe(res);
  }

  @Delete(':hospitalId/:fileName')
  @Roles(Role.SUPER_ADMIN, Role.HOSPITAL_ADMIN)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('hospitalId') hospitalId: string,
    @Param('fileName') fileName: string,
  ) {
    this.hospitalOf(user, hospitalId);
    return this.files.remove(hospitalId, fileName);
  }
}
