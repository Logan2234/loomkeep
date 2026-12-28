import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { BookMilestonesService } from "./book-milestones.service";
import type { ReadingGoalResponseDto } from "./dto/reading-goal-response.dto";
import { UpsertReadingGoalDto } from "./dto/upsert-reading-goal.dto";

@Injectable()
export class ReadingGoalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly milestones: BookMilestonesService,
  ) {}

  /**
   * The user's reading goal for `year` plus their progress: books finished
   * that year (finishedAt-based, regardless of current status — a book
   * reread and put back to READING should stay counted). Every completed
   * BookReading counts once. `target` is 0 with no goal set.
   */
  async getReadingGoal(
    userId: string,
    year: number,
  ): Promise<ReadingGoalResponseDto> {
    const [goal, completed] = await Promise.all([
      this.prisma.readingGoal.findUnique({
        where: { userId_year: { userId, year } },
      }),
      this.milestones.countFinishedInYear(userId, year),
    ]);

    return { year, target: goal?.target ?? 0, completed };
  }

  async upsertReadingGoal(
    userId: string,
    dto: UpsertReadingGoalDto,
  ): Promise<ReadingGoalResponseDto> {
    await this.prisma.readingGoal.upsert({
      where: { userId_year: { userId, year: dto.year } },
      update: { target: dto.target },
      create: { userId, year: dto.year, target: dto.target },
    });

    const completed = await this.milestones.countFinishedInYear(
      userId,
      dto.year,
    );
    return { year: dto.year, target: dto.target, completed };
  }

  async deleteReadingGoal(userId: string, year: number): Promise<void> {
    await this.prisma.readingGoal.deleteMany({ where: { userId, year } });
  }
}
