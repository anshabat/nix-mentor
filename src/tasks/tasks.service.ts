import { Injectable } from '@nestjs/common';

@Injectable()
export class TasksService {
  getHealth() {
    return { status: 'tasks ok' };
  }
}
