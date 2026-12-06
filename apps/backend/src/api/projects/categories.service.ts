import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import type {
  Category,
  CategoryApplied,
  CategoryData,
} from "@teamwise/contracts";

import { PrismaService } from "../../shared/prisma/prisma.service";
import { toCategory } from "./project.mapper";

/**
 * The lead's list of Categories: the sorts of Repository they tell apart.
 * A Category says what a Repository given it starts Excluded from; it does
 * not go on deciding that afterwards.
 */
@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<Category[]> {
    const rows = await this.prisma.category.findMany({
      orderBy: { position: "asc" },
    });
    return rows.map(toCategory);
  }

  async create(data: CategoryData): Promise<Category> {
    await this.assertNameFree(data.name);
    const last = await this.prisma.category.aggregate({
      _max: { position: true },
    });
    const row = await this.prisma.category.create({
      data: { ...data, position: (last._max.position ?? -1) + 1 },
    });
    return toCategory(row);
  }

  async update(id: string, data: CategoryData): Promise<Category> {
    await this.assertNameFree(data.name, id);
    const row = await this.prisma.category.update({ where: { id }, data });
    return toCategory(row);
  }

  /** Its Repositories lose the Category and keep their exclusions. */
  async remove(id: string): Promise<void> {
    await this.prisma.category.delete({ where: { id } });
  }

  async order(categoryIds: string[]): Promise<Category[]> {
    const rows = await this.prisma.category.findMany({ select: { id: true } });
    const known = new Set(rows.map((row) => row.id));
    if (
      categoryIds.length !== known.size ||
      new Set(categoryIds).size !== known.size ||
      !categoryIds.every((id) => known.has(id))
    ) {
      throw new BadRequestException(
        "The Categories have changed. Reload the page and order them again."
      );
    }
    await this.prisma.$transaction(
      categoryIds.map((id, position) =>
        this.prisma.category.update({ where: { id }, data: { position } })
      )
    );
    return this.list();
  }

  /**
   * Excludes every Repository that carries the Category from what the
   * Category starts without. It only ever takes a Repository out of
   * something: what is read today for another reason stays the lead's call.
   */
  async apply(id: string): Promise<CategoryApplied> {
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: { repositories: { include: { repository: true } } },
    });
    if (!category) {
      throw new NotFoundException("That Category no longer exists.");
    }
    const changes = category.repositories.flatMap(({ repository }) => {
      const missing = category.startsWithout.filter(
        (what) => !repository.excluded.includes(what)
      );
      return missing.length === 0
        ? []
        : [
            this.prisma.repository.update({
              where: { id: repository.id },
              data: { excluded: [...repository.excluded, ...missing] },
            }),
          ];
    });
    await this.prisma.$transaction(changes);
    return { changed: changes.length };
  }

  private async assertNameFree(name: string, exceptId?: string) {
    const holder = await this.prisma.category.findFirst({
      where: {
        name: { equals: name, mode: "insensitive" },
        ...(exceptId ? { NOT: { id: exceptId } } : {}),
      },
    });
    if (holder) {
      throw new ConflictException({
        statusCode: 409,
        code: "category_exists",
        message: `There is already a Category called "${holder.name}".`,
        issues: [{ path: "name", message: "Another Category has this name" }],
      });
    }
  }
}
