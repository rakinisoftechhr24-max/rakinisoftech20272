import { useMemo } from "react";
import { createResultsApi } from "./resultsClient.js";
import ResultManagement from "./ResultManagement.jsx";
import TeacherResults from "./TeacherResults.jsx";
import StudentResults from "./StudentResults.jsx";

export default function Results({
  role,
  auth,
  teacher,
  student,
  teachers,
  students,
  classOptions,
  timetableEntries,
  courses,
  onToast,
}) {
  const api = useMemo(
    () => createResultsApi({ role, teacher, student, auth }),
    [role, teacher, student, auth],
  );

  if (role === "Teacher") return <TeacherResults api={api} teacher={teacher} />;
  if (role === "Student") return <StudentResults api={api} />;
  return (
    <ResultManagement
      api={api}
      teachers={teachers}
      students={students}
      classOptions={classOptions}
      timetableEntries={timetableEntries}
      courses={courses}
      onToast={onToast}
    />
  );
}
