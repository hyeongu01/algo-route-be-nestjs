// 문제 가져오기 도구. Claude 스킬(.claude/skills/problem-import)이 쓴다.
//
//   node scripts/problems.mjs fetch <leetcode|programmers> <slug·번호·URL ...>
//     플랫폼에서 메타데이터와 원문을 읽어 JSON 으로 출력한다 (DB 는 건드리지 않음).
//     original 은 요약·제한을 쓰려고 읽는 용도다. 저장하지 않는다.
//   node --env-file=.env.dev scripts/problems.mjs missing <leetcode|programmers>
//     summary 나 constraints 가 빈 문제 목록
//   node scripts/problems.mjs check <fetched.json> <drafts.json>
//     초안 constraints 의 숫자가 원문에 있는지, 원문 숫자가 초안에서 빠지지 않았는지 대조한다
//   node --env-file=.env.dev scripts/problems.mjs upsert <drafts.json>
//     검토한 초안을 DB 에 넣는다. 새 문제는 전부, 있는 문제는 title·url·meta·summary·constraints 만 바꾼다
//     (spice, tags 는 서비스가 정하는 값이라 덮어쓰지 않는다)
//
// DB 를 쓰는 명령은 빌드 결과(dist)의 Prisma 클라이언트와 parseProblemMeta 를 쓴다: 먼저 npm run build.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const UA = 'Mozilla/5.0 (compatible; algo-route-problem-import)';
const PLATFORMS = ['leetcode', 'programmers'];

/** 플랫폼 태그 slug → 서비스 태그 이름. 없는 것은 name: null 로 나가고 초안에서 채운다 */
const TAG_NAMES = {
  array: '배열', 'hash-table': '해시', string: '문자열', stack: '스택', queue: '큐',
  'bracket-sequences': '괄호 문자열', 'linked-list': '연결 리스트', recursion: '재귀',
  'dynamic-programming': '동적 계획법', 'two-pointers': '투 포인터', 'binary-search': '이분 탐색',
  'sliding-window': '슬라이딩 윈도우', sorting: '정렬', greedy: '그리디',
  'depth-first-search': '깊이 우선 탐색', 'breadth-first-search': '너비 우선 탐색',
  'union-find': '유니온 파인드', matrix: '행렬', 'knapsack-problem': '배낭 문제',
  'complete-knapsack': '완전 배낭', quicksort: '퀵 정렬', 'monotonic-stack': '단조 스택',
  'divide-and-conquer': '분할 정복', 'heap-priority-queue': '힙(우선순위 큐)',
  'brute-force': '완전 탐색', graph: '그래프', tree: '트리', 'binary-tree': '이진 트리',
  math: '수학', simulation: '시뮬레이션', backtracking: '백트래킹', 'bit-manipulation': '비트 연산',
  'prefix-sum': '누적 합', trie: '트라이', 'topological-sort': '위상 정렬',
  'shortest-path': '최단 경로', 'binary-search-tree': '이진 탐색 트리', 'counting': '카운팅',
  'monotonic-queue': '단조 큐', 'ordered-set': '정렬된 집합', design: '설계',
};
/** 프로그래머스는 태그가 없어 분류(breadcrumb)로 정한다 */
const PG_CATEGORY_TAGS = {
  '해시': ['hash-table'], '스택/큐': ['stack', 'queue'], '힙(Heap)': ['heap-priority-queue'],
  '정렬': ['sorting'], '완전탐색': ['brute-force'], '탐욕법(Greedy)': ['greedy'],
  '깊이/너비 우선 탐색(DFS/BFS)': ['depth-first-search', 'breadth-first-search'],
  '이분탐색': ['binary-search'], '동적계획법(Dynamic Programming)': ['dynamic-programming'],
  '그래프': ['graph'],
};
const LC_SPICE = { Easy: 1, Medium: 3, Hard: 5 };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

function htmlToText(html) {
  return html
    .replace(/<sup>(.*?)<\/sup>/g, '^$1')
    .replace(/<li[^>]*>/g, '\n- ')
    .replace(/<(br|\/p|\/pre|\/li|\/ul|\/ol|\/h\d|\/tr|\/div)[^>]*>/g, '\n')
    .replace(/<\/t[dh]>/g, '\t')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** slug·번호·URL → 플랫폼 식별자 */
function toExternalId(platform, ref) {
  if (platform === 'leetcode') {
    const m = ref.match(/leetcode\.com\/problems\/([a-z0-9-]+)/);
    const slug = m ? m[1] : ref;
    if (!/^[a-z0-9-]+$/.test(slug)) fail(`리트코드 slug 가 아님: ${ref}`);
    return slug;
  }
  const m = ref.match(/lessons\/(\d+)/);
  const id = m ? m[1] : ref;
  if (!/^\d+$/.test(id)) fail(`프로그래머스 문제 번호가 아님: ${ref}`);
  return id;
}

async function fetchLeetcode(slug) {
  const res = await fetch('https://leetcode.com/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': UA, Referer: 'https://leetcode.com' },
    body: JSON.stringify({
      query: 'query q($s:String!){question(titleSlug:$s){questionFrontendId title titleSlug difficulty isPaidOnly content topicTags{name slug}}}',
      variables: { s: slug },
    }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const q = (await res.json()).data?.question;
  if (!q) throw new Error('문제를 찾을 수 없음');
  if (q.isPaidOnly) throw new Error('유료 문제라 가져오지 않음');
  return {
    platform: 'leetcode',
    externalId: q.titleSlug,
    title: q.title,
    url: `https://leetcode.com/problems/${q.titleSlug}/`,
    spice: LC_SPICE[q.difficulty],
    meta: { questionId: Number(q.questionFrontendId), difficulty: q.difficulty.toLowerCase(), isPaidOnly: q.isPaidOnly },
    tags: q.topicTags.map((t) => ({ slug: t.slug, name: TAG_NAMES[t.slug] ?? null, platformName: t.name })),
    original: htmlToText(q.content ?? ''),
  };
}

async function fetchProgrammers(id) {
  const url = `https://school.programmers.co.kr/learn/courses/30/lessons/${id}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const title = html.match(/data-lesson-title="([^"]*)"/)?.[1];
  const level = html.match(/data-challenge-level="(\d+)"/)?.[1];
  if (!title || level === undefined) throw new Error('문제 페이지 형식이 바뀜 (제목·레벨 없음)');
  const crumbs = [...(html.match(/<ol class="breadcrumb">(.*?)<\/ol>/s)?.[1] ?? '').matchAll(/<li[^>]*>(.*?)<\/li>/gs)]
    .map((m) => htmlToText(m[1]));
  const category = crumbs.length >= 3 ? crumbs[crumbs.length - 2] : undefined;
  const start = html.indexOf('guide-section-description');
  const end = html.indexOf('입출력 예', start);
  const body = start < 0 ? '' : html.slice(start, end > start ? end : start + 20000);
  return {
    platform: 'programmers',
    externalId: id,
    title: htmlToText(title),
    url,
    spice: Math.min(5, Math.max(1, Number(level))),
    meta: { level: Number(level), ...(category ? { category } : {}) },
    tags: (PG_CATEGORY_TAGS[category] ?? []).map((slug) => ({ slug, name: TAG_NAMES[slug] })),
    original: htmlToText(body.replace(/^[^>]*>/, '')),
  };
}

async function cmdFetch(platform, refs) {
  if (refs.length === 0) fail('가져올 문제를 하나 이상 주세요');
  const out = [];
  for (const [i, ref] of refs.entries()) {
    if (i > 0) await sleep(700);
    const externalId = toExternalId(platform, ref);
    try {
      out.push(platform === 'leetcode' ? await fetchLeetcode(externalId) : await fetchProgrammers(externalId));
    } catch (error) {
      out.push({ platform, externalId, error: String(error.message ?? error) });
    }
  }
  console.log(JSON.stringify(out, null, 2));
}

/** 10^5, 2 * 10^4, 1,000,000 같은 숫자 토큰 (쉼표는 뺀다) */
const numbers = (text) =>
  (text.replaceAll(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\^\d+)?(?: \* \d+\^\d+)?/g) ?? []);

function cmdCheck(fetchedFile, draftsFile) {
  const fetched = JSON.parse(fs.readFileSync(fetchedFile, 'utf8'));
  const drafts = JSON.parse(fs.readFileSync(draftsFile, 'utf8'));
  let problems = 0;
  for (const d of drafts) {
    const source = fetched.find((f) => f.platform === d.platform && f.externalId === d.externalId);
    if (!source?.original) {
      console.log(`원문 없음\t${d.externalId}`);
      continue;
    }
    const original = numbers(source.original);
    const draft = numbers(d.constraints ?? '');
    for (const n of draft.filter((n) => !original.includes(n))) {
      console.log(`원문에 없는 숫자\t${d.externalId}\t${n}`);
      problems++;
    }
    const at = source.original.search(/Constraints:|제한사항|제한 사항/);
    const section = at < 0 ? [] : numbers(source.original.slice(at));
    for (const n of new Set(section.filter((n) => !draft.includes(n)))) {
      console.log(`초안에 빠짐? (확인)\t${d.externalId}\t${n}`);
    }
  }
  console.log(problems === 0 ? '대조 끝: 원문에 없는 숫자 없음' : `대조 끝: 원문에 없는 숫자 ${problems}개 — 고쳐야 함`);
  if (problems > 0) process.exitCode = 1;
}

async function openDb() {
  const dist = path.join(root, 'dist');
  if (!fs.existsSync(path.join(dist, 'lib/prisma/generated/client.js'))) fail('dist 가 없음: 먼저 npm run build');
  if (!process.env.DATABASE_URL) fail('DATABASE_URL 이 없음: node --env-file=.env.dev scripts/problems.mjs ...');
  const req = createRequire(path.join(root, 'package.json'));
  const { PrismaClient } = await import(path.join(dist, 'lib/prisma/generated/client.js'));
  const { PrismaPg } = await import(req.resolve('@prisma/adapter-pg'));
  const { parseProblemMeta } = await import(path.join(dist, 'lib/problem/problem-meta.js'));
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  return { prisma, parseProblemMeta };
}

async function cmdMissing(platform) {
  const { prisma } = await openDb();
  try {
    const rows = await prisma.problem.findMany({
      where: { platform, OR: [{ summary: null }, { summary: '' }, { constraints: null }, { constraints: '' }] },
      select: { externalId: true, title: true },
      orderBy: { createdAt: 'asc' },
    });
    console.log(JSON.stringify(rows, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

/** 초안 검사. 원문(original)은 여기서 버려진다: 아래에서 고른 필드만 저장한다 */
function checkDraft(d, parseProblemMeta) {
  const where = `${d.platform}/${d.externalId}`;
  if (!PLATFORMS.includes(d.platform)) throw new Error(`${where}: platform`);
  for (const key of ['externalId', 'title', 'url', 'summary', 'constraints']) {
    if (typeof d[key] !== 'string' || d[key].trim() === '') throw new Error(`${where}: ${key} 가 비었음`);
  }
  if (d.summary.length > 1000 || d.constraints.length > 1000) throw new Error(`${where}: summary·constraints 는 1000자 이하`);
  if (!Number.isInteger(d.spice) || d.spice < 1 || d.spice > 5) throw new Error(`${where}: spice 는 1~5`);
  const tags = d.tags ?? [];
  for (const t of tags) {
    if (!t.slug || !t.name) throw new Error(`${where}: 태그 ${t.slug} 의 한국어 name 이 없음`);
  }
  return {
    platform: d.platform,
    externalId: d.externalId,
    title: d.title.trim(),
    url: d.url,
    spice: d.spice,
    meta: parseProblemMeta(d.platform, d.meta),
    summary: d.summary.trim(),
    constraints: d.constraints.trim(),
    tags: tags.map((t) => ({ slug: t.slug, name: t.name })),
  };
}

async function cmdUpsert(file) {
  const drafts = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(drafts)) fail('초안 파일은 배열이어야 함');
  const { prisma, parseProblemMeta } = await openDb();
  try {
    const problems = drafts.map((d) => checkDraft(d, parseProblemMeta)); // 하나라도 틀리면 아무것도 넣지 않는다
    for (const p of problems) {
      const status = await prisma.$transaction(async (tx) => {
        const key = { platform_externalId: { platform: p.platform, externalId: p.externalId } };
        const found = await tx.problem.findUnique({ where: key, select: { id: true } });
        const fields = { title: p.title, url: p.url, meta: p.meta, summary: p.summary, constraints: p.constraints };
        if (found) {
          await tx.problem.update({ where: key, data: fields });
          return 'updated';
        }
        const tagIds = [];
        for (const t of p.tags) {
          const tag = await tx.tag.upsert({ where: { slug: t.slug }, create: t, update: {}, select: { id: true } });
          tagIds.push(tag.id);
        }
        const created = await tx.problem.create({
          data: { platform: p.platform, externalId: p.externalId, spice: p.spice, ...fields },
          select: { id: true },
        });
        await tx.problemTag.createMany({ data: tagIds.map((tagId) => ({ problemId: created.id, tagId })) });
        return 'created';
      });
      console.log(`${status}\t${p.platform}/${p.externalId}\t${p.title}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

const [command, ...args] = process.argv.slice(2);
const platformArg = (value) => {
  if (!PLATFORMS.includes(value)) fail(`플랫폼은 ${PLATFORMS.join(' | ')}`);
  return value;
};
try {
  if (command === 'check') cmdCheck(args[0] ?? fail('fetched 파일 경로가 필요함'), args[1] ?? fail('drafts 파일 경로가 필요함'));
  else if (command === 'fetch') await cmdFetch(platformArg(args[0]), args.slice(1));
  else if (command === 'missing') await cmdMissing(platformArg(args[0]));
  else if (command === 'upsert') await cmdUpsert(args[0] ?? fail('초안 파일 경로가 필요함'));
  else fail('사용법: fetch <platform> <ref...> | missing <platform> | check <fetched.json> <drafts.json> | upsert <drafts.json>');
} catch (error) {
  fail(`실패: ${error.message ?? error}`);
}
