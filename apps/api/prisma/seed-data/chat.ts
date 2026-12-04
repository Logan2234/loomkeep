import { Emote, PrismaClient } from "@prisma/client";
import type { Catalog, Work } from "./catalog";
import { minutesAgo } from "./helpers";
import type { Username, Users } from "./users";

interface MessageSpec {
  by: Username;
  text?: string;
  /** Minutes before the seed. */
  ago: number;
  spoiler?: boolean;
  work?: Work;
  poll?: { question: string; options: Work[]; votes: [Username, number][] };
  reactions?: [Username, Emote][];
}

const HOUR = 60;
const DAY = 24 * HOUR;

export async function seedChat(
  prisma: PrismaClient,
  users: Users,
  { media, games, books }: Catalog,
): Promise<void> {
  const conversation = async (
    pair: [Username, Username],
    messages: MessageSpec[],
    /** The member who hasn't read the last messages yet, and since when. */
    unread?: [Username, number],
  ) => {
    const lastMessageAt = minutesAgo(messages.at(-1)!.ago);
    const row = await prisma.conversation.create({
      data: {
        // ChatService finds a conversation of two by this exact key.
        pairKey: pair
          .map((name) => users[name].id)
          .sort()
          .join(":"),
        createdAt: minutesAgo(messages[0].ago),
        lastMessageAt,
        members: {
          create: pair.map((name) => ({
            userId: users[name].id,
            joinedAt: minutesAgo(messages[0].ago),
            lastReadAt:
              unread?.[0] === name ? minutesAgo(unread[1]) : lastMessageAt,
          })),
        },
      },
    });

    for (const message of messages) {
      const { work, poll } = message;
      const created = await prisma.message.create({
        data: {
          conversationId: row.id,
          authorId: users[message.by].id,
          text: message.text,
          spoiler: message.spoiler,
          createdAt: minutesAgo(message.ago),
          embeds: work
            ? {
                create: {
                  targetType: work.targetType,
                  targetId: work.id,
                  kind: work.kind,
                  title: work.title,
                  imageUrl: work.imageUrl,
                  href: work.href,
                  year: work.year,
                },
              }
            : undefined,
          reactions: {
            create: (message.reactions ?? []).map(([name, emote]) => ({
              userId: users[name].id,
              emote,
            })),
          },
          poll: poll
            ? {
                create: {
                  question: poll.question,
                  options: {
                    create: poll.options.map((option, position) => ({
                      position,
                      text: option.title,
                      href: option.href,
                      imageUrl: option.imageUrl,
                    })),
                  },
                },
              }
            : undefined,
        },
        include: { poll: { include: { options: true } } },
      });

      for (const [name, position] of poll?.votes ?? []) {
        await prisma.messagePollVote.create({
          data: {
            pollId: created.poll!.id,
            optionId: created.poll!.options.find(
              (option) => option.position === position,
            )!.id,
            userId: users[name].id,
          },
        });
      }
    }
  };

  await conversation(
    ["logan", "alice"],
    [
      {
        by: "alice",
        text: "Tu as commencé Frieren finalement ?",
        ago: 3 * DAY,
      },
      {
        by: "logan",
        text: "Oui ! Trois soirs d'affilée, je suis conquis.",
        ago: 3 * DAY - 12,
        reactions: [["alice", Emote.LOVE]],
      },
      {
        by: "alice",
        text: "Alors regarde ça ensuite.",
        work: media.spiritedAway,
        ago: 2 * DAY,
      },
      {
        by: "logan",
        text: "On choisit le film de samedi ?",
        ago: 5 * HOUR,
        poll: {
          question: "Film de samedi soir",
          options: [media.grandBudapest, media.madMax, media.oldboy],
          votes: [["alice", 0]],
        },
      },
      {
        by: "alice",
        text: "J'ai voté. Je ramène le pop-corn.",
        ago: 40,
      },
      { by: "alice", text: "Et peut-être un dessert.", ago: 38 },
    ],
    ["logan", 4 * HOUR],
  );

  await conversation(
    ["logan", "david"],
    [
      {
        by: "david",
        text: "Alors, l'acte 3 ?",
        work: games.baldursGate,
        ago: 2 * DAY,
      },
      {
        by: "logan",
        text: "Pas encore, je traîne dans les quêtes secondaires.",
        ago: 2 * DAY - 45,
      },
      {
        by: "david",
        text: "Ne fais pas confiance à l'Empereur.",
        spoiler: true,
        ago: DAY,
        reactions: [["logan", Emote.WOW]],
      },
    ],
  );

  await conversation(
    ["alice", "emma"],
    [
      {
        by: "emma",
        text: "Tu me le prêterais ?",
        work: books.leftHand,
        ago: 6 * DAY,
      },
      { by: "alice", text: "Bien sûr, je te l'apporte jeudi.", ago: 5 * DAY },
    ],
  );

  await conversation(
    ["logan", "emma"],
    [{ by: "emma", text: "Merci pour le conseil sur Dune !", ago: 8 * DAY }],
  );
}
