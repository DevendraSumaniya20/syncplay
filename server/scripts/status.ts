/**
 * Who is connected, right now.
 *
 *   npm run status
 *
 * Reads the same two sources the server does: PostgreSQL for durable
 * membership, Redis for live presence. Answers "are both my devices actually
 * in the room" without guessing from logs.
 */
import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import 'dotenv/config';

const BASE = process.env.BASE_URL ?? `http://localhost:${process.env.PORT ?? 4000}`;

const prisma = new PrismaClient();
const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
});

async function checkHealth(): Promise<void> {
  try {
    const res = await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(3_000) });
    const body = (await res.json()) as { status: string; serverTime: number };
    const skew = Date.now() - body.serverTime;
    console.log(`API        up at ${BASE}  (clock skew vs this machine: ${skew}ms)`);
  } catch {
    console.log(`API        DOWN — nothing answering at ${BASE}`);
    console.log('           start it with: npm run dev');
  }
}

async function checkInfra(): Promise<boolean> {
  let ok = true;

  try {
    await prisma.$queryRaw`SELECT 1`;
    console.log('PostgreSQL up');
  } catch {
    console.log('PostgreSQL DOWN — try: docker compose up -d');
    ok = false;
  }

  try {
    // Connect only when idle — in watch mode this runs every couple of seconds,
    // and calling connect() on a live client throws.
    if (redis.status === 'end' || redis.status === 'wait') await redis.connect();
    await redis.ping();
    console.log('Redis      up');
  } catch {
    console.log('Redis      DOWN — try: docker compose up -d');
    ok = false;
  }

  return ok;
}

async function listRooms(): Promise<void> {
  const rooms = await prisma.room.findMany({
    where: { status: 'active' },
    include: { members: { include: { user: { select: { name: true } } } } },
    orderBy: { createdAt: 'desc' },
  });

  if (rooms.length === 0) {
    console.log('\nNo active rooms.');
    return;
  }

  for (const room of rooms) {
    const onlineIds = new Set(await redis.smembers(`room:${room.id}:users`));
    const stateRaw = await redis.get(`room:${room.id}:state`);
    const state = stateRaw ? (JSON.parse(stateRaw) as { isPlaying: boolean; position: number }) : null;

    const nowPlaying = state
      ? `${state.isPlaying ? 'playing' : 'paused'} at ${state.position.toFixed(1)}s`
      : 'no track';

    console.log(`\n${room.code}  ${room.name}`);
    console.log(`  ${onlineIds.size} of ${room.members.length} connected · ${nowPlaying}`);

    for (const member of room.members) {
      const online = onlineIds.has(member.userId);
      // One entry per socket: two devices on the same account show as two.
      const sockets = online
        ? await redis.smembers(`room:${room.id}:user:${member.userId}:sockets`)
        : [];
      const devices = sockets.length > 1 ? `  ${sockets.length} devices` : '';
      const role = member.role === 'host' ? '  host' : '';

      console.log(`    ${online ? '●' : '○'} ${member.user.name}${role}${devices}`);
    }
  }
}

async function snapshot(): Promise<void> {
  await checkHealth();
  const infraOk = await checkInfra();
  if (infraOk) await listRooms();
}

async function main(): Promise<void> {
  const watching = process.argv.includes('--watch');

  if (!watching) {
    await snapshot();
    await prisma.$disconnect();
    redis.disconnect();
    return;
  }

  // Redraw in place so a join or a play shows up without scrolling the terminal.
  for (;;) {
    process.stdout.write('\x1b[2J\x1b[H');
    console.log(`SyncPlay — refreshing every 2s, ctrl-c to stop\n`);
    await snapshot();
    await new Promise(resolve => setTimeout(resolve, 2_000));
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
