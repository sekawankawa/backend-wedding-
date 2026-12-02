import { Test, TestingModule } from '@nestjs/testing';
import { SchedulerController } from './scheduler.controller.js';

describe('SchedulerController', () => {
  let controller: SchedulerController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SchedulerController],
    })
      .useMocker(() => ({}))
      .compile();

    controller = module.get<SchedulerController>(SchedulerController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
