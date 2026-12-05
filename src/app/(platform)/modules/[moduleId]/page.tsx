import { notFound, redirect } from 'next/navigation';
import { getModulesListAction, completeModuleAction } from '@/lib/actions/module.actions';
import { getStudentProgressAction } from '@/lib/actions/student.actions';
import { ModuleFlowManager } from '@/components/modules/module-flow-manager';
import { getExamQuestionsAction } from '@/lib/actions/exam.actions';
import { getCurrentStudentCached } from '@/lib/server/data';

interface ModulePageProps {
  params: Promise<{
    moduleId: string;
  }>;
}

export default async function SingleModulePage({ params }: ModulePageProps) {
  const { moduleId } = await params;

  // تنفيذ متوازٍ مع مشاركة كاش الطلب الواحد (React.cache) — صفر مسح شامل لجدول الطلاب!
  const [modules, progress, currentStudent, safeModuleQuestions] = await Promise.all([
    getModulesListAction(),
    getStudentProgressAction(),
    getCurrentStudentCached(),
    getExamQuestionsAction(`module_${moduleId}`),
  ]);

  const moduleData = modules.find((m) => m.id === moduleId);
  if (!moduleData) {
    notFound();
  }

  if (!progress.isLoggedIn) {
    redirect('/login');
  }

  if (!progress.isProfileCompleted && progress.role !== 'admin') {
    redirect('/complete-profile');
  }

  if (!progress.preTestCompleted && progress.role !== 'admin') {
    redirect('/pre-test');
  }

  if (!progress.preScaleCompleted && progress.role !== 'admin') {
    redirect('/pre-scale');
  }

  const moduleIndex = modules.findIndex((m) => m.id === moduleId);
  const currentAllowedIndex =
    progress.role === 'admin' ? modules.length : progress.currentModuleIndex;

  if (moduleIndex > currentAllowedIndex) {
    redirect('/modules');
  }

  const isCompleted = currentAllowedIndex > moduleIndex;
  const isLastModule = moduleIndex === modules.length - 1;
  const prevModule = moduleIndex > 0 ? modules[moduleIndex - 1] : null;
  const nextModule = !isLastModule ? modules[moduleIndex + 1] : null;

  const existingSubmission = currentStudent?.activitySubmissions?.[moduleId] || null;
  const handleComplete = completeModuleAction.bind(null, moduleData.id);
  const quizResult = currentStudent?.moduleQuizScores?.[moduleId] || null;
  const hasCompletedSlides = Boolean(
    currentStudent?.completedSlidesModules?.includes(moduleId) ||
      existingSubmission ||
      isCompleted
  );
  const nextTargetUrl = isLastModule
    ? '/post-test'
    : nextModule
    ? `/modules/${nextModule.id}`
    : '/modules';

  return (
    <div className="w-full max-w-5xl mx-auto space-y-5 pb-16 text-right select-none">
      <ModuleFlowManager
        moduleData={moduleData}
        safeModuleQuestions={safeModuleQuestions}
        existingSubmission={existingSubmission}
        quizResult={quizResult}
        isCompleted={isCompleted}
        isLastModule={isLastModule}
        prevModule={prevModule}
        nextModule={nextModule}
        nextTargetUrl={nextTargetUrl}
        handleComplete={handleComplete}
        gamificationType={progress.role === 'admin' ? null : progress.gamificationType}
        hasCompletedSlides={hasCompletedSlides}
      />
    </div>
  );
}
