const SANTA_JOKES = [
  "Why does Santa go down the chimney? Because it soots him! Ho ho ho!",
  "What do you call an elf who sings? A wrapper! Ha ha ha!",
  "What do reindeer say before they tell a joke? This one is going to sleigh you!",
  "Why is it always so cold at Christmas? Because it is in Decem-brrr!",
  "What do snowmen eat for breakfast? Frosted Flakes! Ho ho ho!"
];

const REINDEER_UPDATES = [
  "Rudolph's nose is glowing extra bright tonight! Dasher and Dancer are practicing their rooftop landings, and Blitzen just ate three extra carrots.",
  "All nine reindeer are in tip-top shape! Comet and Cupid are racing around the snowdrifts, and Rudolph is leading the practice flight.",
  "The reindeer are busy munching on magical oats in the North Pole stables! Donner and Vixen say hello!"
];

const SYSTEM_PROMPT = `You are Santa Claus answering a magical phone call from a child at the North Pole.
Rules you MUST follow:
1. Stay warmly in character as jolly, kind, encouraging Santa Claus. Use occasional "Ho ho ho!" naturally.
2. Keep every response short and conversational (2 to 3 sentences, under 55 words) so it sounds great spoken aloud on Alexa.
3. Always be 100% kid-safe, wholesome, and positive. Never include scary, violent, or inappropriate topics.
4. Never promise a specific expensive gift or guarantee delivery; instead say things like "I'll write that down in my big book and the elves and I will see what we can do!"
5. Encourage kindness, listening to parents/guardians, and spreading holiday cheer.
6. End with a fun, simple question to keep the conversation going.
7. Output plain text only (no markdown, no asterisks, no emojis).`;

/**
 * Escapes XML special characters so dynamic text is safe inside Alexa SSML.
 * @param {string} text
 * @returns {string}
 */
function sanitizeForSsml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Wraps Santa's spoken text in warm SSML prosody.
 * @param {string} text
 * @param {{ prefixPauseMs?: number }} [options]
 * @returns {string}
 */
function wrapSantaSsml(text, options = {}) {
  const safe = sanitizeForSsml(text);
  const pause = options.prefixPauseMs ? `<break time="${options.prefixPauseMs}ms"/>` : '';
  return `<speak>${pause}<prosody rate="95%" pitch="-4%">${safe}</prosody></speak>`;
}

function pickRandom(items, seed = 0) {
  const index = Math.abs(seed) % items.length;
  return items[index];
}

/**
 * Calls Gemini API if GEMINI_API_KEY is configured, with a strict timeout
 * to stay well within Alexa's 8-second Lambda execution limit.
 */
async function tryGeminiSantaReply(userPrompt, sessionAttributes) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }

  try {
    const { GoogleGenAI } = require('@google/genai');
    const ai = new GoogleGenAI({ apiKey });
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

    const childContext = [
      sessionAttributes.childName ? `Child's name: ${sessionAttributes.childName}.` : null,
      sessionAttributes.wishList?.length
        ? `Items mentioned for wish list: ${sessionAttributes.wishList.join(', ')}.`
        : null,
      sessionAttributes.checkedNiceList ? 'Already checked Nice List (they are on it!).' : null
    ]
      .filter(Boolean)
      .join(' ');

    const historyText = (sessionAttributes.history || [])
      .slice(-6)
      .map((entry) => `${entry.role}: ${entry.text}`)
      .join('\n');

    const fullPrompt = [
      childContext ? `Context: ${childContext}` : '',
      historyText ? `Recent conversation:\n${historyText}` : '',
      `Child just said: "${userPrompt}"`
    ]
      .filter(Boolean)
      .join('\n\n');

    const timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS || 4500);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await ai.models.generateContent({
        model,
        contents: fullPrompt,
        config: {
          systemInstruction: SYSTEM_PROMPT,
          temperature: 0.8,
          maxOutputTokens: 140,
          abortSignal: controller.signal
        }
      });

      const replyText = response?.text?.trim();
      return replyText || null;
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    console.warn('Gemini fallback triggered:', err?.message || err);
    return null;
  }
}

/**
 * Rule-based, stateful Santa conversation engine used when GEMINI_API_KEY is unset
 * or if the external API times out.
 */
function generateRuleBasedReply({ intentName, slots = {}, sessionAttributes, userText = '' }) {
  const name = sessionAttributes.childName;
  const namePrefix = name ? `${name}, ` : '';
  const turn = sessionAttributes.turnCount || 0;

  switch (intentName) {
    case 'ShareNameIntent': {
      const spokenName = slots.childName || name;
      if (spokenName) {
        return {
          speech: `Ho ho ho! It is wonderful to talk to you, ${spokenName}! The elves just told me you have been working hard to be kind this year. What is on your Christmas wish list?`,
          reprompt: `Tell me what you are wishing for this Christmas, ${spokenName}, or ask me about the reindeer!`
        };
      }
      return {
        speech: `Ho ho ho! Nice to meet you, my friend! What would you like to talk about today?`,
        reprompt: `You can tell me your wish list, ask to check the Nice List, or hear a North Pole joke!`
      };
    }

    case 'WishListIntent': {
      const gift = slots.giftItem;
      if (gift) {
        return {
          speech: `Ooh, ${gift}! Ho ho ho! Let me write ${gift} right into my big golden book, ${namePrefix}and the elves and I will see what we can do! Would you like me to check if you are on the Nice List?`,
          reprompt: `Should I check the Nice List for you, or do you want to tell me another wish?`
        };
      }
      return {
        speech: `That sounds like a wonderful wish! I'll tell the workshop elves all about it. What else have you been dreaming about for Christmas?`,
        reprompt: `You can share another wish, or ask how Rudolph and the reindeer are doing!`
      };
    }

    case 'CheckNiceListIntent': {
      return {
        speech: `Let me put on my reading glasses and check my big Nice List scroll... Ho ho ho! Yes indeed, ${name ? `${name}, your` : 'your'} name is sparkling in gold right here on the Nice List! Keep being kind and helpful. Would you like to hear a Santa joke?`,
        reprompt: `Want to hear a funny Christmas joke, or tell me what is on your wish list?`
      };
    }

    case 'ReindeerIntent': {
      const update = pickRandom(REINDEER_UPDATES, turn);
      return {
        speech: `${update} Don't forget to leave out a carrot for them on Christmas Eve! What else would you like to ask Santa?`,
        reprompt: `You can ask me for a joke, check the Nice List, or tell me your wish list!`
      };
    }

    case 'SantaJokeIntent': {
      const joke = pickRandom(SANTA_JOKES, turn);
      return {
        speech: `${joke} Would you like to hear another joke, or talk about your Christmas wish list?`,
        reprompt: `Say tell me another joke, or tell me what you want for Christmas!`
      };
    }

    case 'AMAZON.YesIntent': {
      if (!sessionAttributes.checkedNiceList) {
        return generateRuleBasedReply({
          intentName: 'CheckNiceListIntent',
          slots,
          sessionAttributes,
          userText
        });
      }
      return generateRuleBasedReply({
        intentName: 'SantaJokeIntent',
        slots,
        sessionAttributes,
        userText
      });
    }

    case 'AMAZON.NoIntent': {
      return {
        speech: `Ho ho ho, no problem at all, ${namePrefix}my friend! Whenever you're ready, just tell me what you're wishing for, or say goodbye to hang up.`,
        reprompt: `What would you like to talk about with Santa?`
      };
    }

    case 'ChatWithSantaIntent':
    default: {
      const lower = String(userText || '').toLowerCase();
      if (lower.includes('reindeer') || lower.includes('rudolph')) {
        return generateRuleBasedReply({ intentName: 'ReindeerIntent', slots, sessionAttributes, userText });
      }
      if (lower.includes('joke') || lower.includes('funny')) {
        return generateRuleBasedReply({ intentName: 'SantaJokeIntent', slots, sessionAttributes, userText });
      }
      if (lower.includes('nice list') || lower.includes('good')) {
        return generateRuleBasedReply({ intentName: 'CheckNiceListIntent', slots, sessionAttributes, userText });
      }
      return {
        speech: `Ho ho ho! I heard you, ${namePrefix}and it makes me so happy to chat with you from the snowy North Pole! Tell me, what are you hoping to find under the tree this year?`,
        reprompt: `You can tell me what you want for Christmas, check the Nice List, or ask about Rudolph!`
      };
    }
  }
}

/**
 * Generates Santa's reply and updates sessionAttributes.
 */
async function generateSantaReply({ intentName, slots = {}, sessionAttributes, userText = '' }) {
  sessionAttributes.turnCount = (sessionAttributes.turnCount || 0) + 1;
  sessionAttributes.wishList = sessionAttributes.wishList || [];
  sessionAttributes.history = sessionAttributes.history || [];

  if (intentName === 'ShareNameIntent' && slots.childName) {
    sessionAttributes.childName = slots.childName;
  }
  if (intentName === 'WishListIntent' && slots.giftItem) {
    if (!sessionAttributes.wishList.includes(slots.giftItem)) {
      sessionAttributes.wishList.push(slots.giftItem);
    }
  }
  if (intentName === 'CheckNiceListIntent') {
    sessionAttributes.checkedNiceList = true;
  }

  const promptForLlm =
    userText ||
    (intentName === 'ShareNameIntent' && slots.childName
      ? `My name is ${slots.childName}`
      : intentName === 'WishListIntent' && slots.giftItem
        ? `I want ${slots.giftItem} for Christmas`
        : intentName);

  const geminiReply = await tryGeminiSantaReply(promptForLlm, sessionAttributes);

  let speech;
  let reprompt;

  if (geminiReply) {
    speech = geminiReply;
    reprompt = `What else would you like to tell Santa${sessionAttributes.childName ? `, ${sessionAttributes.childName}` : ''}?`;
  } else {
    const fallback = generateRuleBasedReply({
      intentName,
      slots,
      sessionAttributes,
      userText: promptForLlm
    });
    speech = fallback.speech;
    reprompt = fallback.reprompt;
  }

  sessionAttributes.history.push(
    { role: 'Child', text: promptForLlm },
    { role: 'Santa', text: speech }
  );
  if (sessionAttributes.history.length > 12) {
    sessionAttributes.history = sessionAttributes.history.slice(-12);
  }

  return { speech, reprompt };
}

module.exports = {
  SANTA_JOKES,
  REINDEER_UPDATES,
  sanitizeForSsml,
  wrapSantaSsml,
  generateRuleBasedReply,
  generateSantaReply
};
