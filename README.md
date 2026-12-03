# Call Santa — Amazon Alexa Custom Skill

A kid-safe, interactive Amazon Alexa Custom Skill where kids can say **"Alexa, open call santa"** to have a magical voice conversation with Santa Claus at the North Pole.

## Features

- **In-character Santa Claus**: Answers the phone with *"Ring, ring! Ho ho ho!"*, speaks with warm SSML prosody, remembers the child's name and wish list across turns, checks the Nice List, shares reindeer updates, and tells kid-friendly jokes.
- **Works out of the box**: Includes a stateful, kid-safe conversation engine with zero external API keys required.
- **Optional Gemini AI mode**: Set `GEMINI_API_KEY` on the Lambda function to enable dynamic, open-ended Santa conversations powered by Gemini (with automatic fallback to the built-in engine if the API is unavailable or slow).
- **Kid-safe guardrails**: Marked `isChildDirected: true` in `skill.json`, never promises specific expensive gifts, and keeps responses short and wholesome.

## Project Structure

- `ask-resources.json` — ASK CLI v2 deployment configuration.
- `skill-package/skill.json` — Alexa skill manifest (`KIDS_AND_FAMILY` category).
- `skill-package/interactionModels/custom/en-US.json` — Voice interaction model (`"call santa"` invocation name and intents).
- `lambda/index.js` — Alexa Skills Kit (`ask-sdk-core`) Lambda entrypoint and request handlers.
- `lambda/santaPersona.js` — Santa persona, SSML formatting, optional Gemini integration, and fallback conversation engine.
- `lambda/test/santaSkill.test.js` — Unit tests using Node's built-in test runner.

## Local Testing

```bash
cd lambda
npm install
npm test
```

## Deploying to Alexa

1. Install the Alexa Skills Kit CLI and configure your Amazon Developer & AWS credentials:
   ```bash
   npm install -g ask-cli
   ask configure
   ```
2. Deploy the skill and AWS Lambda function from the project root:
   ```bash
   ask deploy
   ```
3. *(Optional)* Enable dynamic AI Santa responses by setting `GEMINI_API_KEY` in your deployed AWS Lambda function's environment variables.
4. Test in the [Alexa Developer Console](https://developer.amazon.com/alexa/console/ask) Test tab or on an Echo device by saying:
   > **"Alexa, open call santa"**
