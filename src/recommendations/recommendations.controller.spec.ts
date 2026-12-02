import { Test, TestingModule } from '@nestjs/testing';
import { RecommendationsController } from './recommendations.controller.js';

describe('RecommendationsController', () => {
  let controller: RecommendationsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RecommendationsController],
    })
      .useMocker(() => ({}))
      .compile();

    controller = module.get<RecommendationsController>(RecommendationsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
