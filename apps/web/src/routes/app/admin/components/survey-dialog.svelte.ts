/** Whether the "Thanks for hosting" dialog is open: the dashboard reopens it. */
class SurveyDialog {
  open = $state(false);
}

export const surveyDialog = new SurveyDialog();
