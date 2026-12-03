const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { skillBuilder } = require('../index');
const { sanitizeForSsml, wrapSantaSsml } = require('../santaPersona');

function buildRequestEnvelope({ type, intentName, slots = {}, sessionAttributes = {} }) {
  const request =
    type === 'LaunchRequest'
      ? { type: 'LaunchRequest', requestId: 'req-launch-1', locale: 'en-US' }
      : {
          type: 'IntentRequest',
          requestId: `req-${intentName}`,
          locale: 'en-US',
          intent: {
            name: intentName,
            confirmationStatus: 'NONE',
            slots: Object.fromEntries(
              Object.entries(slots).map(([name, value]) => [
                name,
                { name, value, confirmationStatus: 'NONE' }
              ])
            )
          }
        };

  return {
    version: '1.0',
    session: {
      new: type === 'LaunchRequest',
      sessionId: 'amzn1.echo-api.session.test',
      application: { applicationId: 'amzn1.ask.skill.test' },
      attributes: sessionAttributes,
      user: { userId: 'amzn1.ask.account.test' }
    },
    context: {
      System: {
        application: { applicationId: 'amzn1.ask.skill.test' },
        user: { userId: 'amzn1.ask.account.test' },
        device: { deviceId: 'amzn1.ask.device.test', supportedInterfaces: {} }
      }
    },
    request
  };
}

describe('SSML helpers', () => {
  it('escapes XML characters safely', () => {
    assert.equal(sanitizeForSsml('Tom & Jerry <3 "gifts"'), 'Tom &amp; Jerry &lt;3 &quot;gifts&quot;');
  });

  it('wraps text in speak and prosody tags', () => {
    const ssml = wrapSantaSsml('Ho ho ho!', { prefixPauseMs: 250 });
    assert.match(ssml, /^<speak><break time="250ms"\/><prosody rate="95%" pitch="-4%">Ho ho ho!<\/prosody><\/speak>$/);
  });
});

describe('Call Santa Alexa Skill', () => {
  const skill = skillBuilder.create();

  it('greets kids on LaunchRequest and keeps session open', async () => {
    const response = await skill.invoke(buildRequestEnvelope({ type: 'LaunchRequest' }));
    assert.equal(response.response.shouldEndSession, false);
    assert.match(response.response.outputSpeech.ssml, /Santa Claus/);
    assert.ok(response.response.reprompt);
  });

  it('remembers child name across turns and handles WishList + Nice List + Stop', async () => {
    const r1 = await skill.invoke(
      buildRequestEnvelope({
        type: 'IntentRequest',
        intentName: 'ShareNameIntent',
        slots: { childName: 'Maya' }
      })
    );
    assert.equal(r1.sessionAttributes.childName, 'Maya');
    assert.match(r1.response.outputSpeech.ssml, /Maya/);

    const r2 = await skill.invoke(
      buildRequestEnvelope({
        type: 'IntentRequest',
        intentName: 'WishListIntent',
        slots: { giftItem: 'a red bicycle' },
        sessionAttributes: r1.sessionAttributes
      })
    );
    assert.deepEqual(r2.sessionAttributes.wishList, ['a red bicycle']);
    assert.match(r2.response.outputSpeech.ssml, /red bicycle/);

    const r3 = await skill.invoke(
      buildRequestEnvelope({
        type: 'IntentRequest',
        intentName: 'CheckNiceListIntent',
        sessionAttributes: r2.sessionAttributes
      })
    );
    assert.equal(r3.sessionAttributes.checkedNiceList, true);
    assert.match(r3.response.outputSpeech.ssml, /Nice List/);
    assert.match(r3.response.outputSpeech.ssml, /Maya/);

    const r4 = await skill.invoke(
      buildRequestEnvelope({
        type: 'IntentRequest',
        intentName: 'AMAZON.StopIntent',
        sessionAttributes: r3.sessionAttributes
      })
    );
    assert.equal(r4.response.shouldEndSession, true);
    assert.match(r4.response.outputSpeech.ssml, /Goodbye, Maya/);
  });

  it('handles ReindeerIntent, SantaJokeIntent, and FallbackIntent in character', async () => {
    const reindeer = await skill.invoke(
      buildRequestEnvelope({ type: 'IntentRequest', intentName: 'ReindeerIntent' })
    );
    assert.match(reindeer.response.outputSpeech.ssml, /reindeer|Rudolph/i);

    const joke = await skill.invoke(
      buildRequestEnvelope({ type: 'IntentRequest', intentName: 'SantaJokeIntent' })
    );
    assert.equal(joke.response.shouldEndSession, false);

    const fallback = await skill.invoke(
      buildRequestEnvelope({ type: 'IntentRequest', intentName: 'AMAZON.FallbackIntent' })
    );
    assert.match(fallback.response.outputSpeech.ssml, /North Pole|Ho ho ho/);
  });
});
