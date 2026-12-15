'use client';

import { CheckIcon, CodeIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Button } from '../../components/ui/button';
import { useToast } from '../../components/ui/toast';
import { loginHref } from '../../lib/routes';
import { useLessonProgress } from './use-lesson-progress';

/**
 * "Tandai selesai" (FR-06, US-11) and "Coba tulis sendiri". Visitors are offered the login page
 * instead; the button keeps its size while the session is checked, so nothing moves.
 */
export function LessonActions({ lessonId }: { lessonId: string }) {
  const t = useTranslations('lesson');
  const pathname = usePathname();
  const { toast } = useToast();
  const progress = useLessonProgress(lessonId);

  const complete = () => {
    progress.complete({
      onError: () => {
        toast({
          variant: 'danger',
          title: t('saveFailed'),
          action: { label: t('retry'), onClick: complete },
        });
      },
    });
  };

  let mark;
  if (progress.status === 'completed') {
    mark = (
      <p className="inline-flex min-h-11 items-center gap-2 font-medium text-cell-written-mark">
        <CheckIcon aria-hidden="true" className="size-5" strokeWidth={3} />
        {t('completed')}
      </p>
    );
  } else if (progress.signedIn === false) {
    mark = (
      <Button asChild variant="outline">
        <Link href={loginHref(pathname)}>{t('loginToSave')}</Link>
      </Button>
    );
  } else {
    mark = (
      <Button onClick={complete} disabled={progress.signedIn === null || progress.saving}>
        <CheckIcon aria-hidden="true" />
        {t('markComplete')}
      </Button>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      {mark}
      {/* T9.4 fills the Playground with this lesson's input. */}
      <Button asChild variant="outline">
        <Link href={`/playground?lesson=${lessonId}`}>
          <CodeIcon aria-hidden="true" />
          {t('tryYourself')}
        </Link>
      </Button>
    </div>
  );
}
