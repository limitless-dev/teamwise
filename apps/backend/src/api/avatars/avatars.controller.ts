import { Controller, Get, NotFoundException, Param, Res } from "@nestjs/common";
import type { FastifyReply } from "fastify";

import { personSystemSchema } from "@teamwise/contracts";

import { API_PREFIX } from "../../common/api";
import { AvatarService } from "./avatar.service";

/**
 * A person's avatar by the system it comes from and their username there,
 * so any screen that knows a username can show a face. Answers 404 when
 * there is none, and the screen shows initials.
 */
@Controller(`${API_PREFIX}/avatars`)
export class AvatarsController {
  constructor(private readonly avatars: AvatarService) {}

  @Get(":system/:username")
  async avatar(
    @Param("system") system: string,
    @Param("username") username: string,
    @Res({ passthrough: true }) reply: FastifyReply
  ): Promise<Buffer> {
    const parsed = personSystemSchema.safeParse(system);
    const avatar = parsed.success
      ? await this.avatars.get(parsed.data, username)
      : null;
    if (!avatar) {
      // Kept by the browser for a while, so a list of people without
      // avatars does not ask again on every visit.
      void reply.header("Cache-Control", "private, max-age=300");
      throw new NotFoundException({
        statusCode: 404,
        code: "no_avatar",
        message: "There is no avatar for this person.",
      });
    }
    void reply
      .header("Content-Type", avatar.contentType)
      .header("Cache-Control", "private, max-age=3600")
      .header("X-Content-Type-Options", "nosniff")
      // An avatar may be an SVG; opened on its own it must not run anything.
      .header(
        "Content-Security-Policy",
        "default-src 'none'; style-src 'unsafe-inline'; sandbox"
      );
    return Buffer.from(avatar.bytes);
  }
}
