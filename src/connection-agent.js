import { getGenerativeModel, Schema } from 'firebase/ai';

const trim = value => String(value || '').trim().slice(0, 180);
const tokens = value => trim(value).split(/[,;\n]/).map(part => part.trim()).filter(Boolean).slice(0, 2);
const key = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export async function publicGithub(handle) {
  const username = String(handle || '').trim().replace(/^@/, '');
  if (!/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(username)) return [];
  try {
    const response = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=6`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!response.ok) return [];
    const repos = await response.json();
    return repos.filter(repo => !repo.fork && !repo.private).slice(0, 3).map(repo => ({ name: trim(repo.name), description: trim(repo.description), language: trim(repo.language), url: repo.html_url }));
  } catch { return []; }
}

export function commonGround(mine, theirs, myRepos = [], theirRepos = []) {
  const myTopics = tokens(mine.interests), theirTopics = tokens(theirs.interests);
  const exact = myTopics.flatMap(topic => theirTopics.filter(other => key(topic) === key(other)).map(() => topic)).slice(0, 2);
  const myLanguages = [...new Set(myRepos.map(repo => repo.language).filter(Boolean))];
  const theirLanguages = [...new Set(theirRepos.map(repo => repo.language).filter(Boolean))];
  const tech = myLanguages.filter(language => theirLanguages.some(other => key(language) === key(other))).slice(0, 2);
  const common = [...new Set([...exact, ...tech])].slice(0, 2);
  const bridge = !common.length ? [myTopics[0], theirTopics[0]].filter(Boolean) : [];
  return { common, bridge, myTopics, theirTopics, myRepos, theirRepos };
}

export async function conversationIdeas(ai, modelName, mine, theirs, evidence) {
  const publicClues = evidence.publicClues || [];
  const otherTopics = [evidence.myTopics.find(topic => !evidence.common.some(shared => key(shared) === key(topic))), evidence.theirTopics.find(topic => !evidence.common.some(shared => key(shared) === key(topic)))];
  const secondInterestQuestion = otherTopics.every(Boolean)
    ? `${mine.name} mencionó ${otherTopics[0]} y ${theirs.name} ${otherTopics[1]}. ¿Dónde podrían cruzarse esas ideas?`
    : `Sobre ${evidence.common[0]}, ¿qué te interesa explorar y qué has descubierto hasta ahora?`;
  const fallback = publicClues.length === 2 && evidence.common.length
    ? [`A los dos nos interesa ${evidence.common[0]}. ¿Cómo llegaste a ese tema?`, `Encontraron pistas públicas sobre ${publicClues[0].title} y ${publicClues[1].title}. ¿Qué relación ven entre esas ideas?`]
    : publicClues.length === 2
    ? [`Vi que compartieron una pista sobre ${publicClues[0].title}. ¿Cómo llegaste a ese tema?`, `En tu caso apareció ${publicClues[1].title}. ¿Qué parte te interesa más y por qué?`]
    : mine.seek && theirs.offer
    ? [`${theirs.name} puede compartir ${theirs.offer}. ¿Qué te gustaría preguntarle sobre eso?`, `Después de escuchar su respuesta, ¿qué detalle te gustaría entender mejor?`]
    : theirs.seek && mine.offer
      ? [`${theirs.name} quiere aprender sobre ${theirs.seek}. ¿Qué parte le gustaría explorar primero?`, 'Después de su respuesta, pregunta qué ha intentado hasta ahora.']
      : evidence.common.length
    ? [`A los dos nos interesa ${evidence.common[0]}. ¿Cómo llegaste a ese tema?`, secondInterestQuestion]
    : evidence.bridge.length === 2
      ? [`Tú exploras ${evidence.bridge[1]} y yo ${evidence.bridge[0]}. ¿Ves algún punto de encuentro entre ambos?`, `¿Qué te entusiasma más de ${evidence.bridge[1]}?`]
      : ['¿Qué idea te trajo a este evento?', 'Después de su respuesta, ¿qué detalle te gustaría entender mejor?'];
  if (!ai) return fallback;
  try {
    const model = getGenerativeModel(ai, {
      model: modelName,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: Schema.object({ properties: { questions: Schema.array({ items: Schema.string(), minItems: 2, maxItems: 2 }) } })
      }
    });
    const prompt = `Propón exactamente dos preguntas breves y naturales en español de México para que estas dos personas que están juntas ahora empiecen a hablar. Cada pregunta debe mencionar literalmente al menos uno de sus intereses compartidos o una palabra distintiva de un título de pista pública aportada. Si hay intereses comunes y dos pistas públicas, la primera pregunta menciona un interés común y la segunda conecta las dos pistas sin afirmar que sus autores sean la misma persona. Una debe invitar a escuchar y hacer una pregunta de seguimiento sobre la respuesta real. Nunca saludes ni hagas preguntas genéricas. Usa "tú" y "ustedes"; nunca "vosotros", "os", "vuestro" ni conjugaciones peninsulares. No inventes coincidencias ni información de redes. Evita un tono de venta. Datos aportados voluntariamente: persona A ${JSON.stringify({ name: mine.name, intro: mine.intro, interests: evidence.myTopics, offer: mine.offer, seek: mine.seek, repos: evidence.myRepos.map(r => ({ name: r.name, description: r.description, language: r.language })) })}; persona B ${JSON.stringify({ name: theirs.name, intro: theirs.intro, interests: evidence.theirTopics, offer: theirs.offer, seek: theirs.seek, repos: evidence.theirRepos.map(r => ({ name: r.name, description: r.description, language: r.language })) })}. Coincidencias verificables: ${JSON.stringify(evidence.common)}. Intereses diferentes que podrían conectar: ${JSON.stringify(evidence.bridge)}. Pistas públicas que las personas eligieron y verificaron (título y fuente, no inferir identidad): ${JSON.stringify(publicClues)}. Devuelve solo JSON.`;
    const result = await model.generateContent(prompt);
    const parsed = JSON.parse(result.response.text());
    const questions = Array.isArray(parsed.questions) ? parsed.questions.slice(0, 2).filter(item => typeof item === 'string').map(item => trim(item)) : [];
    const anchors = [...evidence.common, ...publicClues.map(clue => clue.title).flatMap(title => key(title).split(' ').filter(word => word.length >= 5))].map(key).filter(Boolean);
    const groundedInInput = item => !anchors.length || anchors.some(anchor => (` ${key(item)} `).includes(` ${anchor} `));
    const hasCommon = item => evidence.common.some(topic => (` ${key(item)} `).includes(` ${key(topic)} `));
    const hasClue = item => anchors.slice(evidence.common.length).some(anchor => (` ${key(item)} `).includes(` ${anchor} `));
    const balanced = publicClues.length === 2 && evidence.common.length ? hasCommon(questions[0] || '') && hasClue(questions[1] || '') : true;
    return questions.length === 2 && balanced && questions.every(item => item && groundedInInput(item) && !/\b(?:vosotros|vuestro\w*|os|sois|sol[eé]is|ten[eé]is|hab[eé]is|pod[eé]is)\b/i.test(item)) ? questions : fallback;
  } catch { return fallback; }
}
