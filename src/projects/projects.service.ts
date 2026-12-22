import { Injectable } from '@nestjs/common';

@Injectable()
export class ProjectsService {
  getHealth() {
    return { status: 'projects ok' };
  }
}
