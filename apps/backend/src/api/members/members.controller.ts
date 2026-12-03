import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from "@nestjs/common";

import {
  memberInputSchema,
  type Member,
  type MemberData,
} from "@teamwise/contracts";

import { API_PREFIX } from "../../common/api";
import { ZodBody } from "../../common/zod-body.pipe";
import { MembersService } from "./members.service";

@Controller(`${API_PREFIX}/members`)
export class MembersController {
  constructor(private readonly service: MembersService) {}

  @Get()
  list(): Promise<Member[]> {
    return this.service.list();
  }

  @Post()
  create(
    @Body(new ZodBody(memberInputSchema)) body: MemberData
  ): Promise<Member> {
    return this.service.create(body);
  }

  @Patch(":id")
  update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodBody(memberInputSchema)) body: MemberData
  ): Promise<Member> {
    return this.service.update(id, body);
  }

  @Delete(":id")
  @HttpCode(204)
  remove(@Param("id", ParseUUIDPipe) id: string): Promise<void> {
    return this.service.remove(id);
  }
}
