import { Question } from '../data/questions';
import { Questionnaire } from './endpoints';

/** Same words ignoring the manual line breaks the app uses to fit its layout. */
const sameText = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim();

/**
 * The app's question with the server's wording laid over it: title, help text, the options and whether one or several can
 * be picked all come from the server. The app keeps its own photo, caption and layout.
 */
export function mergeQuestion(local: Question, server?: Questionnaire['questions'][number]): Question {
  if (!server) {
    return local;
  }
  const options = [...server.options].sort((a, b) => a.position - b.position).map(option => option.label);
  return {
    ...local,
    title: server.prompt && !sameText(server.prompt, local.title) ? server.prompt : local.title,
    subtitle: server.help_text && !sameText(server.help_text, local.subtitle) ? server.help_text : local.subtitle,
    options: options.length ? options : local.options,
    multiple: server.selection_mode === 'multi',
    required: server.required,
  };
}
