const Alexa = require('ask-sdk-core');
const { generateSantaReply, wrapSantaSsml } = require('./santaPersona');

function getSlotValue(handlerInput, slotName) {
  return Alexa.getSlotValue(handlerInput.requestEnvelope, slotName) || '';
}

const LaunchRequestHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'LaunchRequest';
  },
  handle(handlerInput) {
    const sessionAttributes = handlerInput.attributesManager.getSessionAttributes();
    sessionAttributes.turnCount = 0;
    sessionAttributes.wishList = [];
    sessionAttributes.history = [];
    handlerInput.attributesManager.setSessionAttributes(sessionAttributes);

    const speech =
      'Ring, ring! Ho ho ho! Hello there! You have reached Santa Claus right here at the North Pole! Who am I speaking with today?';
    const reprompt =
      'Ho ho ho! Tell me your name, or tell me what you are wishing for this Christmas!';

    return handlerInput.responseBuilder
      .speak(wrapSantaSsml(speech, { prefixPauseMs: 250 }))
      .reprompt(wrapSantaSsml(reprompt))
      .getResponse();
  }
};

const SantaConversationHandler = {
  canHandle(handlerInput) {
    if (Alexa.getRequestType(handlerInput.requestEnvelope) !== 'IntentRequest') {
      return false;
    }
    const intentName = Alexa.getIntentName(handlerInput.requestEnvelope);
    return [
      'ShareNameIntent',
      'WishListIntent',
      'CheckNiceListIntent',
      'ReindeerIntent',
      'SantaJokeIntent',
      'ChatWithSantaIntent',
      'AMAZON.YesIntent',
      'AMAZON.NoIntent'
    ].includes(intentName);
  },
  async handle(handlerInput) {
    const intentName = Alexa.getIntentName(handlerInput.requestEnvelope);
    const sessionAttributes = handlerInput.attributesManager.getSessionAttributes();

    const slots = {
      childName: getSlotValue(handlerInput, 'childName'),
      giftItem: getSlotValue(handlerInput, 'giftItem'),
      utterance: getSlotValue(handlerInput, 'utterance')
    };

    const userText = slots.utterance || slots.giftItem || slots.childName || '';

    const { speech, reprompt } = await generateSantaReply({
      intentName,
      slots,
      sessionAttributes,
      userText
    });

    handlerInput.attributesManager.setSessionAttributes(sessionAttributes);

    return handlerInput.responseBuilder
      .speak(wrapSantaSsml(speech))
      .reprompt(wrapSantaSsml(reprompt))
      .getResponse();
  }
};

const HelpIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.HelpIntent'
    );
  },
  handle(handlerInput) {
    const speech =
      'Ho ho ho! You are on the phone with Santa! You can tell me your name, share your Christmas wish list, ask me to check the Nice List, ask about Rudolph, or ask for a joke. What would you like to do?';

    return handlerInput.responseBuilder
      .speak(wrapSantaSsml(speech))
      .reprompt(wrapSantaSsml('What would you like to talk about with Santa?'))
      .getResponse();
  }
};

const CancelAndStopIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      (Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.CancelIntent' ||
        Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.StopIntent')
    );
  },
  handle(handlerInput) {
    const sessionAttributes = handlerInput.attributesManager.getSessionAttributes();
    const name = sessionAttributes.childName ? `, ${sessionAttributes.childName}` : '';
    const speech = `Ho ho ho! Goodbye${name}! Be kind, listen to your grown-ups, and remember that Santa is cheering for you! Merry Christmas!`;

    return handlerInput.responseBuilder
      .speak(wrapSantaSsml(speech))
      .withShouldEndSession(true)
      .getResponse();
  }
};

const FallbackIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.FallbackIntent'
    );
  },
  async handle(handlerInput) {
    const sessionAttributes = handlerInput.attributesManager.getSessionAttributes();
    const { speech, reprompt } = await generateSantaReply({
      intentName: 'ChatWithSantaIntent',
      slots: {},
      sessionAttributes,
      userText: ''
    });

    handlerInput.attributesManager.setSessionAttributes(sessionAttributes);

    return handlerInput.responseBuilder
      .speak(wrapSantaSsml(speech))
      .reprompt(wrapSantaSsml(reprompt))
      .getResponse();
  }
};

const SessionEndedRequestHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'SessionEndedRequest';
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder.getResponse();
  }
};

const ErrorHandler = {
  canHandle() {
    return true;
  },
  handle(handlerInput, error) {
    console.error('Error handled:', error);
    const speech =
      'Ho ho ho! The North Pole snowstorm made the phone crackle for a second! Could you say that again?';

    return handlerInput.responseBuilder
      .speak(wrapSantaSsml(speech))
      .reprompt(wrapSantaSsml('What did you say, my friend?'))
      .getResponse();
  }
};

const skillBuilder = Alexa.SkillBuilders.custom()
  .addRequestHandlers(
    LaunchRequestHandler,
    SantaConversationHandler,
    HelpIntentHandler,
    CancelAndStopIntentHandler,
    FallbackIntentHandler,
    SessionEndedRequestHandler
  )
  .addErrorHandlers(ErrorHandler);

exports.handler = skillBuilder.lambda();
exports.skillBuilder = skillBuilder;
