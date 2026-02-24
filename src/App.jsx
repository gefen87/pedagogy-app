import './App.css';
import React, { useState, useEffect, useRef } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, Legend } from 'recharts';
import { Trash2, User, Download, Users, BookOpen, AlertCircle, ArrowRight, Calendar, Plus, TrendingUp, Pencil, StickyNote, Settings, Activity, Home, Tag, AlertTriangle, PieChart, Printer, FileText, LogOut } from 'lucide-react';

import { signInWithPopup, signOut, onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, provider, db } from "./firebase"; 

import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    const dataLabel = payload[0].name === "ממוצע קבוצתי" ? "ממוצע" : "ציון";
    return (
      <div style={{ backgroundColor: 'white', padding: '12px', border: '1px solid #e2e8f0', borderRadius: '8px', textAlign: 'right', direction: 'rtl', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
        <p style={{ margin: '0 0 5px 0', fontWeight: 'bold', color: '#1e293b' }}>{label}</p>
        <p style={{ margin: 0, color: '#3b82f6', fontWeight: '500' }}>{dataLabel}: {payload[0].value}</p>
      </div>
    );
  }
  return null;
};

function DashboardApp({ user, handleLogout }) {
  const [viewHistory, setViewHistory] = useState(['home']); 
  const currentView = viewHistory[viewHistory.length - 1]; 

  const navigateTo = (view) => {
    if (viewHistory[viewHistory.length - 1] !== view) setViewHistory([...viewHistory, view]);
  };
  const goBack = () => { if (viewHistory.length > 1) setViewHistory(viewHistory.slice(0, -1)); };
  const goHome = () => setViewHistory(['home']);

  const printRef = useRef(); 
  const [isExporting, setIsExporting] = useState(false);

  const exportToPDF = async () => {
    if (!printRef.current) return;
    setIsExporting(true); 
    
    setTimeout(async () => {
      try {
        const element = printRef.current;
        const canvas = await html2canvas(element, {
          scale: 2, 
          useCORS: true,
          backgroundColor: '#f1f5f9'
        });
        
        const imgData = canvas.toDataURL('image/jpeg', 0.95); 
        const pdf = new jsPDF('p', 'mm', 'a4');
        
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
        
        pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight);
        
        const safeClassName = activeClass ? activeClass.name.replace(/[^a-zA-Z0-9א-ת]/g, '_') : 'Class';
        pdf.save(`Report_${safeClassName}.pdf`);
        
      } catch (error) {
        console.error('שגיאה בייצוא ל-PDF:', error);
        alert('אירעה שגיאה בייצוא הקובץ. אנא נסה שוב.');
      } finally {
        setIsExporting(false); 
      }
    }, 500);
  };

  const [showAtRiskModal, setShowAtRiskModal] = useState(false);
  const [showAllStudentsModal, setShowAllStudentsModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [modalHistory, setModalHistory] = useState(null); 
  
  const [dialogConfig, setDialogConfig] = useState({
    isOpen: false, type: 'prompt', title: '', message: '', inputValue: '', isDanger: false, onConfirm: null
  });

  const closeDialog = () => setDialogConfig(prev => ({ ...prev, isOpen: false }));
  const openPrompt = (title, message, onConfirm) => setDialogConfig({ isOpen: true, type: 'prompt', title, message, inputValue: '', isDanger: false, onConfirm });
  const openConfirm = (title, message, onConfirm, isDanger = false) => setDialogConfig({ isOpen: true, type: 'confirm', title, message, inputValue: '', isDanger, onConfirm });

  const [isDataLoaded, setIsDataLoaded] = useState(false); 
  const [classesData, setClassesData] = useState({});
  const [studentNotes, setStudentNotes] = useState({});
  const [teacherProfile, setTeacherProfile] = useState({ name: user.displayName || 'מורה המערכת', subject: 'היסטוריה' });
  const [activeClassId, setActiveClassId] = useState(null);

  useEffect(() => {
    const loadDataFromCloud = async () => {
      try {
        const userRef = doc(db, 'users', user.uid);
        const docSnap = await getDoc(userRef);
        
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data.classesData) {
            setClassesData(data.classesData);
            const keys = Object.keys(data.classesData);
            if (keys.length > 0 && !activeClassId) {
              setActiveClassId(keys[0]);
            }
          }
          if (data.studentNotes) setStudentNotes(data.studentNotes);
          if (data.teacherProfile) setTeacherProfile(data.teacherProfile);
        }
      } catch (error) {
        console.error("שגיאה במשיכת נתונים מהענן:", error);
      } finally {
        setIsDataLoaded(true);
      }
    };
    loadDataFromCloud();
  }, [user.uid]);

  useEffect(() => {
    if (!isDataLoaded) return;
    const saveDataToCloud = async () => {
      try {
        const userRef = doc(db, 'users', user.uid);
        await setDoc(userRef, { classesData, studentNotes, teacherProfile }, { merge: true });
      } catch (error) {
        console.error("שגיאה בשמירה לענן:", error);
      }
    };
    const timeoutId = setTimeout(() => { saveDataToCloud(); }, 1000);
    return () => clearTimeout(timeoutId);
  }, [classesData, studentNotes, teacherProfile, isDataLoaded, user.uid]);

  const activeClass = activeClassId && classesData[activeClassId] ? classesData[activeClassId] : null;
  const examsHistory = activeClass ? activeClass.examsHistory : [];
  const [activeExamId, setActiveExamId] = useState(null);
  
  useEffect(() => {
    if (examsHistory.length > 0) {
      setActiveExamId(Math.max(...examsHistory.map(e => e.id)));
    } else {
      setActiveExamId(null);
    }
  }, [activeClassId, examsHistory.length]); 

  const [viewFilter, setViewFilter] = useState('all'); 
  const [sortMethod, setSortMethod] = useState('last-name'); 
  const [selectedStudent, setSelectedStudent] = useState(null);

  const currentExam = examsHistory.find(e => e.id === activeExamId) || null;
  const students = currentExam ? currentExam.students : [];

  const getActiveStudentsList = () => {
    if (activeClass?.students && activeClass.students.length > 0) return activeClass.students;
    if (examsHistory.length > 0) return examsHistory[examsHistory.length - 1].students.map(s => ({ id: s.id, name: s.name, tags: s.tags || [] }));
    return [];
  };
  const activeStudentsList = getActiveStudentsList();

  const setExamsHistoryForClass = (newExamsHistory) => {
    if (!activeClassId) return;
    setClassesData(prev => ({
      ...prev,
      [activeClassId]: {
        ...prev[activeClassId],
        examsHistory: typeof newExamsHistory === 'function' ? newExamsHistory(prev[activeClassId].examsHistory) : newExamsHistory
      }
    }));
  };

  const createNewClass = () => {
    openPrompt('הוספת כיתה חדשה', 'הזן את שם הכיתה החדשה (לדוגמה: יא\' 3):', (className) => {
      const newId = 'class_' + Date.now();
      setClassesData(prev => ({
        ...prev,
        [newId]: { id: newId, name: className, students: [], examsHistory: [] }
      }));
      setActiveClassId(newId);
      goHome();
    });
  };

  const deleteCurrentClass = () => {
    if (!activeClass) return;
    openConfirm(
      'מחיקת כיתה', 
      `האם אתה בטוח שברצונך למחוק את "כיתה ${activeClass.name}"? פעולה זו תמחק את כל התלמידים והמבחנים של כיתה זו מהענן ולא ניתנת לביטול.`, 
      () => {
        const newClassesData = { ...classesData };
        delete newClassesData[activeClassId];
        setClassesData(newClassesData);
        const remainingClassIds = Object.keys(newClassesData);
        if (remainingClassIds.length > 0) setActiveClassId(remainingClassIds[0]);
        else setActiveClassId(null);
        goHome();
      }, 
      true
    );
  };

  const updateStudentNote = (studentId, noteText) => {
    setStudentNotes({ ...studentNotes, [studentId]: noteText });
  };

  const updateStudentTags = (studentId, newTags) => {
    setClassesData(prev => {
      const targetClass = prev[activeClassId];
      const updatedExams = targetClass.examsHistory.map(exam => ({
        ...exam,
        students: exam.students.map(s => s.id === studentId ? { ...s, tags: newTags } : s)
      }));
      const updatedStudents = (targetClass.students || []).map(s => s.id === studentId ? { ...s, tags: newTags } : s);
      return { ...prev, [activeClassId]: { ...targetClass, examsHistory: updatedExams, students: updatedStudents } };
    });
    if (selectedStudent && selectedStudent.id === studentId) {
      setSelectedStudent({ ...selectedStudent, tags: newTags });
    }
  };

  const promptAddTag = (studentId, currentTags = []) => {
    openPrompt('הוספת תגית', 'הזן תגית חדשה (לדוגמה: בנים, בנות, עולים חדשים):', (newTag) => {
      if (!currentTags.includes(newTag)) updateStudentTags(studentId, [...currentTags, newTag]);
    });
  };

  const removeTag = (studentId, currentTags, tagToRemove) => {
    openConfirm('הסרת תגית', `האם להסיר את התגית "${tagToRemove}" מהתלמיד?`, () => {
      updateStudentTags(studentId, currentTags.filter(t => t !== tagToRemove));
    }, true);
  };

  const handleExamTitleChange = (newTitle) => {
    const updatedExams = examsHistory.map(exam => exam.id === activeExamId ? { ...exam, title: newTitle } : exam);
    setExamsHistoryForClass(updatedExams);
  };

  // === מנגנון שינוי משקל הציון (באחוזים) ===
  const handleExamWeightChange = (newWeight) => {
    const parsedWeight = newWeight === '' ? '' : Number(newWeight);
    const updatedExams = examsHistory.map(exam => exam.id === activeExamId ? { ...exam, weight: parsedWeight } : exam);
    setExamsHistoryForClass(updatedExams);
  };

  const quickAddStudent = (newName) => {
    if (!newName || newName.trim() === '') return;
    setClassesData(prevClasses => {
      const targetClass = prevClasses[activeClassId];
      let maxId = 0;
      Object.values(prevClasses).forEach(c => {
        (c.students || []).forEach(s => { if(s.id > maxId) maxId = s.id; });
        c.examsHistory.forEach(e => e.students.forEach(s => { if(s.id > maxId) maxId = s.id; }));
      });
      const newId = maxId + 1;
      const newStudent = { id: newId, name: newName.trim(), score: '', tags: [] };

      const updatedExams = targetClass.examsHistory.map(exam => ({
        ...exam,
        students: [...exam.students, newStudent]
      }));
      
      const currentStudents = targetClass.students || (targetClass.examsHistory.length > 0 ? targetClass.examsHistory[targetClass.examsHistory.length - 1].students.map(s => ({id: s.id, name: s.name, tags: s.tags})) : []);
      const updatedStudents = [...currentStudents, { id: newId, name: newName.trim(), tags: [] }];

      return { ...prevClasses, [activeClassId]: { ...targetClass, examsHistory: updatedExams, students: updatedStudents } };
    });
  };

  const addStudentGlobally = () => {
    openPrompt('צירוף תלמיד לכיתה', 'הכנס את שמו של התלמיד החדש שיצטרף לכיתה:', (newName) => {
      quickAddStudent(newName);
    });
  };

  const deleteStudentFromRoster = (studentId) => {
    setClassesData(prev => {
      const targetClass = prev[activeClassId];
      const updatedStudents = (targetClass.students || []).filter(s => s.id !== studentId);
      const updatedExams = targetClass.examsHistory.map(exam => ({
        ...exam,
        students: exam.students.filter(s => s.id !== studentId)
      }));
      return { ...prev, [activeClassId]: { ...targetClass, students: updatedStudents, examsHistory: updatedExams } };
    });
  };

  const createNewExam = () => {
    const newId = examsHistory.length > 0 ? Math.max(...examsHistory.map(e => e.id)) + 1 : 1;
    const today = new Date();
    const dateStr = `${today.getDate().toString().padStart(2, '0')}/${(today.getMonth() + 1).toString().padStart(2, '0')}/${today.getFullYear()}`;
    
    const baseStudents = activeStudentsList.map(s => ({ ...s, score: '' }));
    
    // מוגדר כברירת מחדל משקל של 100
    const newExam = { id: newId, title: `מבחן חדש ${newId}`, date: dateStr, weight: 100, students: baseStudents };
    setExamsHistoryForClass([...examsHistory, newExam]);
    setActiveExamId(newId);
    setViewFilter('all');
    navigateTo('lab');
  };

  const updateStudentsInExam = (newStudentsArr) => {
    const updatedExams = examsHistory.map(exam => exam.id === activeExamId ? { ...exam, students: newStudentsArr } : exam);
    setExamsHistoryForClass(updatedExams);
  };

  const handleScoreChange = (id, newScore) => {
    let parsedScore;
    if (['נעדר', 'לא הגיש', 'פסול'].includes(newScore)) {
      parsedScore = newScore;
    } else {
      parsedScore = newScore === '' ? '' : Number(newScore);
    }
    const updated = students.map(s => s.id === id ? { ...s, score: parsedScore } : s);
    updateStudentsInExam(updated);
  };

  const handleNameChange = (id, newName) => {
    const updated = students.map(s => s.id === id ? { ...s, name: newName } : s);
    updateStudentsInExam(updated);
    
    setClassesData(prev => {
      const targetClass = prev[activeClassId];
      if (!targetClass.students) return prev;
      const updatedStudents = targetClass.students.map(s => s.id === id ? { ...s, name: newName } : s);
      return { ...prev, [activeClassId]: { ...targetClass, students: updatedStudents } };
    });
  };

  const resetAllData = () => {
    openConfirm(
      'איפוס נתונים - מחיקה מהענן', 
      'אזהרה חמורה: האם אתה בטוח שברצונך למחוק את כל הנתונים, הכיתות והמבחנים מהענן? לא ניתן לבטל פעולה זו.', 
      async () => {
        try {
          const userRef = doc(db, 'users', user.uid);
          await setDoc(userRef, { classesData: {}, studentNotes: {}, teacherProfile: { name: user.displayName, subject: 'היסטוריה' } });
          window.location.reload(); 
        } catch(e) {
          console.error(e);
        }
      }, true
    );
  };

  // === חישוב ממוצע משוקלל (מתחשב במשקל שהוזן לכל מבחן) ===
  const allStudentsWithAvg = activeStudentsList.map(student => {
    let totalScore = 0;
    let totalWeight = 0;
    
    examsHistory.forEach(ex => {
      const s = ex.students.find(st => st.id === student.id);
      if (s && typeof s.score === 'number') {
        const w = ex.weight !== undefined ? Number(ex.weight) : 100;
        totalScore += (s.score * w);
        totalWeight += w;
      }
    });
    
    const studentAvg = totalWeight > 0 ? (totalScore / totalWeight) : 0;
    return { ...student, overallAvg: studentAvg };
  }).sort((a, b) => a.name.localeCompare(b.name, 'he')); 

  const overallAtRiskStudents = allStudentsWithAvg.filter(s => s.overallAvg > 0 && s.overallAvg < 60);
  const overallAtRiskCount = overallAtRiskStudents.length;

  const validOverallAvgs = allStudentsWithAvg.map(s => s.overallAvg).filter(avg => avg > 0);
  const overallAverageNum = validOverallAvgs.length ? (validOverallAvgs.reduce((a, b) => a + b, 0) / validOverallAvgs.length) : 0;
  const overallAverage = overallAverageNum.toFixed(1);

  const generateTagInsights = () => {
    const allTags = Array.from(new Set(activeStudentsList.flatMap(s => s.tags || [])));
    const stats = allTags.map(tag => {
      const studentsWithTag = allStudentsWithAvg.filter(s => (s.tags || []).includes(tag));
      const validAvgs = studentsWithTag.map(s => s.overallAvg).filter(avg => avg > 0);
      const tagAvg = validAvgs.length ? validAvgs.reduce((a,b) => a+b, 0) / validAvgs.length : 0;
      return { tag: tag, 'ממוצע קבוצתי': Number(tagAvg.toFixed(1)), count: studentsWithTag.length };
    }).filter(t => t.count > 0);
    return stats.sort((a,b) => b['ממוצע קבוצתי'] - a['ממוצע קבוצתי']);
  };

  const getLearningPaceInsights = () => {
    if (examsHistory.length < 2) return { topImprovers: [], declining: [] };
    const firstExam = examsHistory[0];
    const lastExam = examsHistory[examsHistory.length - 1];

    const diffs = activeStudentsList.map(student => {
      const firstScore = firstExam.students.find(s => s.id === student.id)?.score;
      const lastScore = lastExam.students.find(s => s.id === student.id)?.score;
      if (typeof firstScore === 'number' && typeof lastScore === 'number') {
        return { name: student.name, diff: lastScore - firstScore, current: lastScore };
      }
      return null;
    }).filter(s => s !== null);

    const topImprovers = [...diffs].sort((a, b) => b.diff - a.diff).filter(s => s.diff > 5).slice(0, 3);
    const declining = [...diffs].sort((a, b) => a.diff - b.diff).filter(s => s.diff < -5).slice(0, 3);
    return { topImprovers, declining };
  };

  const validScores = students.map(s => s.score).filter(s => typeof s === 'number' && s >= 0 && s <= 100);
  const currentAvgNum = validScores.length ? (validScores.reduce((a, b) => a + b, 0) / validScores.length) : 0;
  const currentAverage = currentAvgNum.toFixed(1);

  const sortedValidScores = [...validScores].sort((a, b) => a - b);
  const median = sortedValidScores.length === 0 ? 0 :
                 sortedValidScores.length % 2 === 0
                 ? ((sortedValidScores[sortedValidScores.length/2 - 1] + sortedValidScores[sortedValidScores.length/2]) / 2).toFixed(1)
                 : sortedValidScores[Math.floor(sortedValidScores.length/2)].toFixed(1);
  const gradeRange = sortedValidScores.length > 0 ? (sortedValidScores[sortedValidScores.length-1] - sortedValidScores[0]) : 0;
  const gradedStudentsCount = students.filter(s => s.score !== '').length;

  const calculateStandardDeviation = () => {
    if (validScores.length === 0) return 0;
    const squareDiffs = validScores.map(v => Math.pow(v - currentAvgNum, 2));
    const avgSquareDiff = squareDiffs.reduce((a, b) => a + b, 0) / validScores.length;
    return Math.sqrt(avgSquareDiff).toFixed(1);
  };
  const stdDev = calculateStandardDeviation();

  // גזירת ממוצע היסטורי (מתחשב במשקלים) לצורך זיהוי אנומליות
  const getHistoricalAvg = (studentId) => {
    const pastExams = examsHistory.filter(e => e.id !== activeExamId);
    let totalScore = 0;
    let totalWeight = 0;
    
    pastExams.forEach(e => {
      const s = e.students.find(st => st.id === studentId);
      if (s && typeof s.score === 'number') {
        const w = e.weight !== undefined ? Number(e.weight) : 100;
        totalScore += (s.score * w);
        totalWeight += w;
      }
    });
    return totalWeight > 0 ? (totalScore / totalWeight) : null;
  };

  let displayedStudents = [...students];
  if (viewFilter === 'at-risk') {
    displayedStudents = displayedStudents.filter(s => typeof s.score === 'number' && s.score >= 0 && s.score < 60);
  }

  displayedStudents.sort((a, b) => {
    if (sortMethod === 'score-desc') return (typeof b.score === 'number' ? b.score : -1) - (typeof a.score === 'number' ? a.score : -1);
    if (sortMethod === 'score-asc') return (typeof a.score === 'number' ? a.score : 101) - (typeof b.score === 'number' ? b.score : 101);
    if (sortMethod === 'first-name') return (a.name.split(' ')[0] || '').localeCompare(b.name.split(' ')[0] || '', 'he');
    if (sortMethod === 'last-name') {
      const getLastName = (fullName) => fullName.split(' ').length > 1 ? fullName.split(' ').slice(1).join(' ') : fullName;
      return getLastName(a.name).localeCompare(getLastName(b.name), 'he');
    }
    return 0;
  });

  const exportToCSV = () => {
    let csvContent = "data:text/csv;charset=utf-8,\uFEFF";
    csvContent += "שם התלמיד,ציון\n";
    displayedStudents.forEach(student => {
      csvContent += `${student.name},${student.score !== '' ? student.score : ''}\n`;
    });
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `ציונים_${currentExam ? currentExam.title : 'כיתה'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const trendData = examsHistory.map(exam => {
    const valid = exam.students.map(s => s.score).filter(s => typeof s === 'number');
    const avg = valid.length ? (valid.reduce((a, b) => a + b, 0) / valid.length) : 0;
    return { name: exam.title, 'ממוצע כיתתי': Number(avg.toFixed(1)) };
  });

  const getStudentTrendData = (studentId) => {
    return examsHistory.map(exam => {
      const studentRecord = exam.students.find(s => s.id === studentId);
      const score = studentRecord && typeof studentRecord.score === 'number' ? studentRecord.score : null;
      const validExScores = exam.students.map(s => s.score).filter(s => typeof s === 'number');
      const examAvg = validExScores.length ? (validExScores.reduce((a, b) => a + b, 0) / validExScores.length) : 0;
      return { name: exam.title, 'ציון תלמיד': score, 'ממוצע כיתתי': Number(examAvg.toFixed(1)) };
    }).filter(data => data['ציון תלמיד'] !== null);
  };

  const generateStudentFeedback = (studentTrendData, currentScore) => {
    if (currentScore === '') return { text: "⏳ הציון למבחן זה טרם הוזן.", type: "neutral" };
    if (typeof currentScore === 'string') return { text: `📌 הסטטוס למבחן זה: ${currentScore}. אינו משוקלל בממוצע.`, type: "neutral" };
    if (currentScore < 60) return { text: "⚠️ התלמיד מתקשה ונמצא מתחת לרף המעבר. דורש תגבור או שיחת בירור.", type: "warning" };
    if (studentTrendData.length < 2) return { text: "ℹ️ אין עדיין מספיק מבחנים קודמים להצגת מגמה מדויקת.", type: "neutral" };
    
    const firstScore = studentTrendData[0]['ציון תלמיד'];
    const lastScore = studentTrendData[studentTrendData.length - 1]['ציון תלמיד'];
    const diff = lastScore - firstScore;

    if (diff >= 10) return { text: "🌟 כל הכבוד! מגמת שיפור מרשימה ויציבה בציונים.", type: "success" };
    if (diff > 0 && diff < 10) return { text: "📈 מגמת שיפור מתונה. התלמיד בדרך הנכונה.", type: "success" };
    if (diff <= -10) return { text: "📉 ירידה חדה בציונים לאורך זמן. מומלץ לבדוק מה הסיבה.", type: "warning" };
    if (diff < 0 && diff > -10) return { text: "🔽 ירידה קלה בציונים. כדאי לעקוב במבחן הבא.", type: "neutral" };
    return { text: "➖ התלמיד שומר על יציבות בציונים.", type: "neutral" };
  };

  const renderCustomDialog = () => {
    if (!dialogConfig.isOpen) return null;
    const handleConfirm = () => {
      if (dialogConfig.type === 'prompt' && dialogConfig.inputValue.trim() === '') return;
      if (dialogConfig.onConfirm) {
        dialogConfig.type === 'prompt' ? dialogConfig.onConfirm(dialogConfig.inputValue.trim()) : dialogConfig.onConfirm();
      }
      closeDialog();
    };
    return (
      <div className="modal-overlay" style={{zIndex: 9999}} onClick={closeDialog}>
        <div className="custom-dialog-content" onClick={e => e.stopPropagation()}>
          <h3 style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
            {dialogConfig.isDanger && <AlertTriangle color="#ef4444" size={24} />}
            {dialogConfig.title}
          </h3>
          <p>{dialogConfig.message}</p>
          {dialogConfig.type === 'prompt' && (
            <input autoFocus type="text" className="dialog-input" value={dialogConfig.inputValue}
              onChange={e => setDialogConfig({...dialogConfig, inputValue: e.target.value})}
              onKeyDown={e => e.key === 'Enter' && handleConfirm()}
            />
          )}
          <div className="dialog-actions">
            <button className="dialog-btn dialog-btn-cancel" onClick={closeDialog}>ביטול</button>
            <button className={`dialog-btn ${dialogConfig.isDanger ? 'dialog-btn-danger' : 'dialog-btn-confirm'}`} onClick={handleConfirm}>
              אישור
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderAllStudentsModal = () => {
    if (!showAllStudentsModal) return null;
    return (
      <div className="modal-overlay" onClick={() => setShowAllStudentsModal(false)}>
        <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ width: '500px' }}>
          <button className="close-modal-btn" onClick={() => setShowAllStudentsModal(false)}>✕</button>
          <h2 style={{ marginBottom: '5px' }}>ניהול תלמידים: כיתה {activeClass?.name}</h2>
          <p style={{ color: '#64748b', marginBottom: '20px' }}>רשימת התלמידים המשויכים לכיתה וממוצע הציונים שלהם (משוקלל).</p>

          <ul className="all-students-list">
            {allStudentsWithAvg.map(student => (
              <li key={student.id} className="all-students-list-item">
                <div className="at-risk-info">
                  <span className="at-risk-name">{student.name}</span>
                  <div className="student-tags-container">
                    {(student.tags || []).map(tag => (
                      <span key={tag} className="student-tag">
                        {tag}
                        <button className="remove-tag-btn" onClick={() => removeTag(student.id, student.tags, tag)}>✕</button>
                      </span>
                    ))}
                    <button className="add-tag-btn" onClick={() => promptAddTag(student.id, student.tags)}>+ הוסף תגית</button>
                  </div>
                </div>
                <div style={{display: 'flex', alignItems: 'center', gap: '15px'}}>
                  <span className="at-risk-avg" style={{ color: '#64748b', marginTop: 0 }}>
                    ממוצע: {student.overallAvg > 0 ? student.overallAvg.toFixed(1) : '-'}
                  </span>
                  <button className="profile-btn" style={{ background: '#e0e7ff', color: '#4f46e5' }}
                    onClick={() => {
                      setShowAllStudentsModal(false);
                      setModalHistory('allStudents');
                      const studentInCurrentExam = students.find(s => s.id === student.id) || student;
                      setSelectedStudent(studentInCurrentExam);
                    }} title="למעבר לכרטיס תלמיד"
                  >
                    <User size={18} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <button className="add-btn" style={{ marginTop: '20px', width: '100%' }} onClick={addStudentGlobally}>
            + צרף תלמיד חדש לכיתה
          </button>
        </div>
      </div>
    );
  };

  const renderAtRiskModal = () => {
    if (!showAtRiskModal) return null;
    return (
      <div className="modal-overlay" onClick={() => setShowAtRiskModal(false)}>
        <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ width: '450px' }}>
          <button className="close-modal-btn" onClick={() => setShowAtRiskModal(false)}>✕</button>
          <h2 style={{ marginBottom: '5px' }}>תלמידים בסיכון: כיתה {activeClass?.name}</h2>
          <p style={{ color: '#64748b', marginBottom: '20px' }}>תלמידים עם ממוצע ציונים כולל מתחת ל-60:</p>

          {overallAtRiskStudents.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '20px', background: '#ecfdf5', borderRadius: '8px', color: '#047857' }}>
              <strong>מעולה! 🎉</strong><br/>אין תלמידים בסיכון עקבי בכיתה זו.
            </div>
          ) : (
            <ul className="at-risk-list">
              {overallAtRiskStudents.map(student => (
                <li key={student.id} className="at-risk-list-item" style={{ borderRight: '4px solid #ef4444' }}>
                  <div className="at-risk-info">
                    <span className="at-risk-name">{student.name}</span>
                    <span className="at-risk-avg">ממוצע כולל: {student.overallAvg.toFixed(1)}</span>
                  </div>
                  <button className="profile-btn" style={{ background: '#e0e7ff', color: '#4f46e5' }}
                    onClick={() => {
                      setShowAtRiskModal(false);
                      setModalHistory('atRisk');
                      const studentInCurrentExam = students.find(s => s.id === student.id) || student;
                      setSelectedStudent(studentInCurrentExam);
                    }} title="למעבר לכרטיס תלמיד"
                  >
                    <User size={18} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  };

  const renderStudentModal = () => {
    if (!selectedStudent) return null;
    
    // שליפת הסטודנט העדכני מתוך הרשימה הכוללת (שמכילה את הממוצע המשוקלל)
    const currentStudentWithAvg = allStudentsWithAvg.find(s => s.id === selectedStudent.id) || selectedStudent;
    const studentOverallAvg = currentStudentWithAvg.overallAvg || 0;

    const trendDataForStudent = getStudentTrendData(selectedStudent.id);
    const feedback = generateStudentFeedback(trendDataForStudent, selectedStudent.score !== undefined ? selectedStudent.score : studentOverallAvg);

    // חישוב דירוג אחוזוני מבוסס על הממוצע הרב-שנתי (המתוקן והמשוקלל)
    const validAvgsForRanking = allStudentsWithAvg.map(s => s.overallAvg).filter(a => a > 0).sort((a, b) => a - b);
    let percentileText = "אין מספיק נתונים";
    if (validAvgsForRanking.length > 0 && studentOverallAvg > 0) {
      const lowerOrEqualCount = validAvgsForRanking.filter(a => a <= studentOverallAvg).length;
      const percentile = Math.round((lowerOrEqualCount / validAvgsForRanking.length) * 100);
      percentileText = `אחוזון ${percentile} (עוקף ${percentile}% מהכיתה)`;
    }

    let forecastText = "חסרים מבחנים לחישוב";
    let forecastRange = "";
    if (trendDataForStudent.length >= 2) {
      const scores = trendDataForStudent.map(d => d['ציון תלמיד']);
      const n = scores.length;
      let totalDiff = 0;
      for(let i=1; i<n; i++) {
         totalDiff += (scores[i] - scores[i-1]);
      }
      const avgChange = totalDiff / (n - 1);
      const lastScore = scores[n - 1];
      const predictedScore = Math.min(100, Math.max(0, Math.round(lastScore + avgChange)));
      
      let diffs = [];
      for(let i=1; i<n; i++) diffs.push(scores[i] - scores[i-1]);
      const diffMean = diffs.reduce((a,b)=>a+b,0)/diffs.length;
      const diffVariance = diffs.reduce((a,b)=>a + Math.pow(b - diffMean, 2), 0) / diffs.length;
      const stdError = Math.max(4, Math.round(Math.sqrt(diffVariance))); 
      
      const minF = Math.max(0, predictedScore - stdError);
      const maxF = Math.min(100, predictedScore + stdError);
      
      forecastText = `מגמה משוערת: ${predictedScore} נק'`;
      forecastRange = `רווח בר-סמך: ${minF} עד ${maxF}`;
    }

    return (
      <div className="modal-overlay" onClick={() => { setSelectedStudent(null); setModalHistory(null); }}>
        <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ width: '600px', paddingTop: '40px' }}>
          <button className="close-modal-btn" onClick={() => { setSelectedStudent(null); setModalHistory(null); }}>✕</button>
          
          {modalHistory && (
            <button className="modal-back-btn" onClick={() => {
                if (modalHistory === 'allStudents') setShowAllStudentsModal(true);
                if (modalHistory === 'atRisk') setShowAtRiskModal(true);
                setSelectedStudent(null);
                setModalHistory(null);
              }}>
              <ArrowRight size={16} /> חזור לרשימה
            </button>
          )}

          <div className="student-card-header">
            <h2 style={{marginTop: '10px', display:'flex', alignItems:'center', gap:'10px'}}>
              מעקב אישי: {selectedStudent.name}
            </h2>
            <div className="student-tags-container" style={{marginBottom: '15px'}}>
              <Tag size={14} color="#64748b"/> 
              {(selectedStudent.tags || []).length > 0 ? 
                selectedStudent.tags.map(tag => <span key={tag} className="student-tag">{tag}</span>) : 
                <span style={{fontSize: '12px', color: '#94a3b8'}}>ללא תגיות מיוחדות</span>
              }
            </div>
            
            {currentExam && selectedStudent.score !== undefined ? (
              <p>מבחן נוכחי: <strong>{selectedStudent.score !== '' ? selectedStudent.score : '-'}</strong> {typeof selectedStudent.score === 'number' && `| פער מהממוצע: ${(selectedStudent.score - currentAvgNum).toFixed(1)}`}</p>
            ) : (
              <p>ממוצע רב שנתי (משוקלל): <strong>{studentOverallAvg ? studentOverallAvg.toFixed(1) : '-'}</strong></p>
            )}
          </div>
          
          <div className={`student-feedback-badge ${feedback.type}`}>{feedback.text}</div>

          <div className="insights-grid" style={{ marginBottom: '20px' }}>
            <div className="insight-card" style={{ borderRight: '4px solid #8b5cf6' }}>
              <h4 style={{ color: '#8b5cf6', margin: '0 0 5px 0' }}>דירוג יחסי לכיתה</h4>
              <p style={{ margin: 0, fontSize: '18px', fontWeight: 'bold', color: '#1e293b' }}>{percentileText}</p>
              <p style={{ margin: '5px 0 0 0', fontSize: '13px', color: '#64748b' }}>מיקום התלמיד בהשוואה לשאר הכיתה.</p>
            </div>
            <div className="insight-card" style={{ borderRight: '4px solid #f59e0b' }}>
              <h4 style={{ color: '#f59e0b', margin: '0 0 5px 0' }}>תחזית למבחן הבא</h4>
              <p style={{ margin: 0, fontSize: '18px', fontWeight: 'bold', color: '#1e293b' }}>{forecastText}</p>
              <p style={{ margin: '5px 0 0 0', fontSize: '13px', color: '#64748b' }}>{forecastRange ? forecastRange : 'מבוסס קצב למידה נוכחי'}</p>
            </div>
          </div>

          <div style={{ marginBottom: '20px' }}>
            <h4 style={{textAlign: 'center', marginBottom: '10px'}}>גרף התקדמות לאורך שנת הלימודים</h4>
            <div dir="ltr" style={{ height: '250px', width: '100%' }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendDataForStudent} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} padding={{ left: 30, right: 30 }} />
                  <YAxis domain={[0, 100]} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend />
                  <Line type="monotone" dataKey="ציון תלמיד" stroke="#10b981" strokeWidth={3} dot={{ r: 5, fill: '#10b981' }} activeDot={{ r: 8 }} />
                  <Line type="monotone" dataKey="ממוצע כיתתי" stroke="#94a3b8" strokeWidth={2} strokeDasharray="5 5" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="teacher-notes-section">
            <h4><StickyNote size={18} /> הערות פדגוגיות (נשמר בתיק התלמיד)</h4>
            <textarea 
              className="teacher-notes-textarea"
              placeholder="הוסף הערה: תוספת זמן 25%, לקות למידה, נעדר משיעורים..."
              value={studentNotes[selectedStudent.id] || ''}
              onChange={(e) => updateStudentNote(selectedStudent.id, e.target.value)}
            />
          </div>
        </div>
      </div>
    );
  };

  const renderSettingsModal = () => {
    if (!showSettings) return null;
    return (
      <div className="modal-overlay" onClick={() => setShowSettings(false)}>
        <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ width: '400px' }}>
          <button className="close-modal-btn" onClick={() => setShowSettings(false)}>✕</button>
          <h2 style={{ marginBottom: '5px' }}>הגדרות פרופיל אישי</h2>
          <p style={{ color: '#64748b', marginBottom: '25px' }}>עדכן את פרטי התצוגה שלך במערכת</p>
          <div className="form-group">
            <label>שם המורה המציג:</label>
            <input type="text" value={teacherProfile.name} onChange={(e) => setTeacherProfile({...teacherProfile, name: e.target.value})} />
          </div>
          <div className="form-group">
            <label>מקצוע לימוד עיקרי:</label>
            <input type="text" value={teacherProfile.subject} onChange={(e) => setTeacherProfile({...teacherProfile, subject: e.target.value})} />
          </div>
        </div>
      </div>
    );
  };

  if (!isDataLoaded) {
    return (
      <div className="dashboard-home" style={{textAlign: 'center', paddingTop: '100px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '20px'}}>
         <Activity size={48} color="#3b82f6" className="animate-spin" />
         <h2 style={{color: '#64748b'}}>טוען את הכיתות שלך מהענן...</h2>
      </div>
    );
  }

  if (!activeClassId || !activeClass) {
    return (
      <div className="dashboard-home" style={{textAlign: 'center', paddingTop: '100px'}}>
        {renderCustomDialog()}
        <div className="kpi-icon" style={{margin: '0 auto 20px auto', width: '80px', height: '80px'}}>
          <BookOpen size={40} color="#3b82f6" />
        </div>
        <h1 style={{color: '#0f172a'}}>היי {user.displayName}, ברוך הבא למערכת!</h1>
        <p style={{color: '#64748b', fontSize: '18px', marginBottom: '40px'}}>נראה שאין לך עדיין כיתות בחשבון זה. בוא נתחיל ביצירת הכיתה הראשונה שלך.</p>
        <button className="add-btn" onClick={createNewClass} style={{margin: '0 auto', maxWidth: '300px'}}>
          <Plus size={24} /> יצירת כיתה ראשונה
        </button>
        <button onClick={handleLogout} style={{ marginTop: '20px', background: 'transparent', color: '#ef4444', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', margin: '30px auto' }}>
          <LogOut size={16} /> התנתק
        </button>
      </div>
    );
  }

  if (currentView === 'home') {
    return (
      <div className="dashboard-home">
        {renderCustomDialog()}
        
        {!isExporting && (
          <div className="class-selector-container">
            <strong>כיתה פעילה:</strong>
            <select className="class-selector" value={activeClassId} onChange={(e) => setActiveClassId(e.target.value)}>
              {Object.values(classesData).map(c => <option key={c.id} value={c.id}>כיתה {c.name}</option>)}
            </select>
            <button className="add-class-btn" onClick={createNewClass}>+ הוסף כיתה</button>
            <button className="delete-class-btn" onClick={deleteCurrentClass} title="מחק את הכיתה הנוכחית">
              <Trash2 size={18} style={{marginLeft: '6px'}} /> מחק כיתה
            </button>
          </div>
        )}

        <div className="welcome-header">
          <div className="header-title-row">
            {user.photoURL && <img src={user.photoURL} alt="Profile" style={{width: '45px', height: '45px', borderRadius: '50%', marginLeft: '15px', border: '2px solid #3b82f6'}} />}
            <h1>שלום, {teacherProfile.name} 👋</h1>
            {!isExporting && (
              <>
                <button className="edit-profile-btn" onClick={() => setShowSettings(true)} title="הגדרות פרופיל"><Settings size={22} /></button>
                <button className="edit-profile-btn" onClick={handleLogout} title="התנתק מהמערכת"><LogOut size={22} color="#ef4444" /></button>
              </>
            )}
          </div>
          <p>מבט על: נתוני ההזנה של <strong>כיתה {activeClass.name}</strong> 🌍</p>
        </div>

        {examsHistory.length === 0 ? (
          <div style={{ background: 'white', borderRadius: '12px', padding: '40px', boxShadow: '0 4px 15px rgba(0,0,0,0.05)', textAlign: 'center' }}>
            <div style={{ margin: '0 auto 20px auto', width: '60px', height: '60px', backgroundColor: '#eff6ff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#3b82f6' }}>
              <Users size={30} />
            </div>
            <h2 style={{ fontSize: '28px', color: '#0f172a', marginBottom: '10px' }}>בואו נקים את רשימת התלמידים</h2>
            <p style={{ color: '#64748b', fontSize: '16px', marginBottom: '30px' }}>הקלידו שם תלמיד/ה ולחצו Enter כדי לבנות את הרשימה (ניתן לערוך ולהוסיף גם אחר כך).</p>

            <div style={{ maxWidth: '500px', margin: '0 auto', background: '#f8fafc', padding: '25px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
                <input 
                  id="quick-student-input"
                  type="text" 
                  placeholder="שם התלמיד/ה..." 
                  style={{ flex: 1, padding: '12px 15px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '16px', fontFamily: 'inherit' }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      quickAddStudent(e.target.value);
                      e.target.value = '';
                    }
                  }}
                />
                <button 
                  className="add-btn" 
                  style={{ margin: 0, width: 'auto', padding: '0 25px', backgroundColor: '#3b82f6' }} 
                  onClick={() => {
                    const input = document.getElementById('quick-student-input');
                    if(input) {
                      quickAddStudent(input.value);
                      input.value = '';
                    }
                  }}
                >
                  הוסף
                </button>
              </div>

              <div style={{ textAlign: 'right' }}>
                <h4 style={{ margin: '0 0 10px 0', color: '#334155' }}>רשימת הכיתה ({activeStudentsList.length}):</h4>
                {activeStudentsList.length === 0 ? (
                  <div style={{ color: '#94a3b8', fontSize: '14px', fontStyle: 'italic', textAlign: 'center', padding: '20px 0' }}>
                    טרם הוזנו תלמידים.
                  </div>
                ) : (
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0, maxHeight: '200px', overflowY: 'auto' }}>
                    {activeStudentsList.map(s => (
                      <li key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 15px', borderBottom: '1px solid #e2e8f0', background: 'white', marginBottom: '5px', borderRadius: '6px' }}>
                        <span style={{ fontWeight: '500', color: '#1e293b' }}>{s.name}</span>
                        <button 
                          onClick={() => deleteStudentFromRoster(s.id)} 
                          style={{ color: '#ef4444', background: 'transparent', border: 'none', cursor: 'pointer', padding: '0', display: 'flex', alignItems: 'center' }}
                          title="הסר תלמיד"
                        >
                          <Trash2 size={16} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <button 
              className="create-exam-btn" 
              onClick={createNewExam}
              disabled={activeStudentsList.length === 0}
              style={{ 
                marginTop: '30px',
                opacity: activeStudentsList.length === 0 ? 0.5 : 1,
                cursor: activeStudentsList.length === 0 ? 'not-allowed' : 'pointer'
              }}
            >
              <Plus size={24} /> סיימתי, צור מבחן ראשון לכיתה
            </button>
          </div>
        ) : (
          <>
            <div className="kpi-grid">
              <div className="kpi-card" onClick={() => !isExporting && setShowAllStudentsModal(true)}>
                <div className="kpi-icon"><Users size={32} /></div>
                <div className="kpi-data"><h3>{activeStudentsList.length}</h3><p>תלמידים רשומים {isExporting ? '' : '(לחץ לניהול)'}</p></div>
              </div>
              <div className="kpi-card" onClick={() => !isExporting && navigateTo('exams-list')}>
                <div className="kpi-icon success"><BookOpen size={32} /></div>
                <div className="kpi-data"><h3>{overallAverage}</h3><p>ממוצע רב-שנתי (משוקלל)</p></div>
              </div>
              <div className="kpi-card" onClick={() => !isExporting && setShowAtRiskModal(true)}>
                <div className="kpi-icon alert"><AlertCircle size={32} /></div>
                <div className="kpi-data"><h3>{overallAtRiskCount}</h3><p>תלמידים בסיכון עקבי (ממוצע &lt; 60)</p></div>
              </div>
            </div>

            <div className="dashboard-chart-card">
              <div className="dashboard-chart-header">
                <TrendingUp size={24} color="#3b82f6" />
                <h2>מגמת הישגי כיתה {activeClass?.name} לאורך זמן</h2>
              </div>
              
              <div dir="ltr" style={{ height: '300px', width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 14 }} padding={{ left: 30, right: 30 }} />
                    <YAxis domain={[0, 100]} axisLine={false} tickLine={false} />
                    <Tooltip content={<CustomTooltip />} />
                    <Line type="monotone" dataKey="ממוצע כיתתי" stroke="#3b82f6" strokeWidth={3} dot={{ r: 6, fill: '#3b82f6' }} activeDot={{ r: 8 }} isAnimationActive={!isExporting} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {!isExporting && (
              <div className="action-section" style={{ textAlign: 'center', marginTop: '0', display: 'flex', gap: '20px', justifyContent: 'center' }}>
                <button className="create-exam-btn" onClick={createNewExam}>
                  <Plus size={24} /> יצירת מבחן חדש 
                </button>
                <button className="create-exam-btn btn-purple" onClick={() => navigateTo('reports')}>
                  <PieChart size={24} /> דוחות וחתכים חכמים
                </button>
              </div>
            )}
          </>
        )}

        {!isExporting && examsHistory.length > 0 && (
           <div style={{ textAlign: 'center', marginTop: '30px' }}>
             <button onClick={resetAllData} style={{ background: 'transparent', color: '#94a3b8', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>
               איפוס מערכת ומחיקת נתוני הענן
             </button>
           </div>
        )}

        {renderSettingsModal()}
        {renderAtRiskModal()}
        {renderAllStudentsModal()}
        {renderStudentModal()}
      </div>
    );
  }

  if (currentView === 'reports') {
    const tagInsights = generateTagInsights() || [];
    const learningPace = getLearningPaceInsights() || { topImprovers: [], declining: [] };

    return (
      <div className="reports-container" ref={printRef} style={{ padding: '20px', background: '#f1f5f9' }}>
        {renderCustomDialog()}
        
        {!isExporting && (
          <div className="top-nav" style={{ marginBottom: '30px', display: 'flex', gap: '10px' }}>
            <button className="back-btn" onClick={goBack}><ArrowRight size={18} /> חזור לדשבורד</button>
            <button 
              className="report-print-btn" 
              onClick={exportToPDF} 
              style={{
                marginRight: 'auto', 
                backgroundColor: isExporting ? '#e2e8f0' : '#3b82f6',
                color: isExporting ? '#64748b' : 'white',
                border: 'none',
                padding: '10px 20px'
              }}
              disabled={isExporting}
            >
              {isExporting ? <Activity size={18} className="animate-spin" /> : <FileText size={18} />}
              {isExporting ? 'מכין קובץ...' : 'הורד כ-PDF'}
            </button>
          </div>
        )}

        <div className="welcome-header">
          <h1>דוח חתכים פדגוגי - כיתה {activeClass.name} 📊</h1>
          <p>השוואת ביצועים וזיהוי מגמות למידה המבוססות על נתוני האמת של הכיתה.</p>
        </div>

        <div className="report-section">
          <h3><Tag size={24} color="#8b5cf6"/> חיתוך דמוגרפי: ביצועים לפי קבוצות יעד (תגיות)</h3>
          {tagInsights.length === 0 ? (
            <p style={{color: '#64748b'}}>לא הוגדרו תגיות לתלמידים בכיתה זו. הוסף תגיות (כמו 'בנים', 'עולים חדשים') כדי לראות השוואה.</p>
          ) : (
            <div dir="ltr" style={{ height: '350px', width: '100%', marginTop: '20px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={tagInsights} layout="vertical" margin={{ top: 5, right: 30, left: 80, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                  <XAxis type="number" domain={[0, 100]} />
                  <YAxis dataKey="tag" type="category" width={120} tick={{ fontSize: 14, fill: '#334155', textAnchor: 'end', dx: -10 }} />
                  {!isExporting && <Tooltip content={<CustomTooltip />} cursor={{fill: '#f1f5f9'}} />}
                  <Bar dataKey="ממוצע קבוצתי" fill="#8b5cf6" radius={[0, 6, 6, 0]} barSize={30} label={{ position: 'right', fill: '#475569', dx: 5 }} isAnimationActive={!isExporting} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="report-section">
          <h3><TrendingUp size={24} color="#10b981"/> מדד מהירות למידה (מגמות אישיות)</h3>
          <p style={{color: '#64748b', marginBottom: '20px'}}>משווה את הישגי התלמיד מהמבחן הראשון ועד למבחן האחרון בסדרה.</p>
          
          <div className="insights-grid">
            <div className="insight-card" style={{borderRight: '4px solid #10b981'}}>
              <h4>🏆 מצטיינים במגמת שיפור</h4>
              {learningPace.topImprovers.length === 0 ? (
                <p>אין נתונים מספיקים להצגה.</p>
              ) : (
                <ul className="insight-list">
                  {learningPace.topImprovers.map((s, i) => (
                    <li key={i}>
                      <span>{s.name} (ציון אחרון: {s.current})</span>
                      <strong style={{color: '#10b981'}}>+{s.diff} נק'</strong>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="insight-card" style={{borderRight: '4px solid #ef4444'}}>
              <h4>⚠️ נסיגה יחסית (דורש התערבות)</h4>
              {learningPace.declining.length === 0 ? (
                <p>מצוין, אין תלמידים בנסיגה חדה.</p>
              ) : (
                <ul className="insight-list">
                  {learningPace.declining.map((s, i) => (
                    <li key={i}>
                      <span>{s.name} (ציון אחרון: {s.current})</span>
                      <strong style={{color: '#ef4444'}}>{s.diff} נק'</strong>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

      </div>
    );
  }

  if (currentView === 'exams-list') {
    return (
      <div className="dashboard-home">
        {renderCustomDialog()}
        <div className="top-nav" style={{ marginBottom: '30px', display: 'flex', gap: '10px' }}>
          <button className="back-btn" onClick={goBack}><ArrowRight size={18} /> חזור למסך הקודם</button>
          <button className="back-btn" onClick={goHome} style={{ border: 'none', background: 'transparent' }}><Home size={18} /> דשבורד ראשי</button>
        </div>
        
        <div className="welcome-header">
          <h1>היסטוריית מבחנים - כיתה {activeClass?.name} 📚</h1>
          <p>בחר מבחן לעריכת הציונים והשם שלו.</p>
        </div>

        <div className="exams-list">
          {examsHistory.map(exam => {
            const exValid = exam.students.map(s => s.score).filter(s => typeof s === 'number');
            const exAvg = exValid.length ? (exValid.reduce((a, b) => a + b, 0) / exValid.length).toFixed(1) : 0;
            return (
              <div key={exam.id} className="exam-item" onClick={() => { setActiveExamId(exam.id); setViewFilter('all'); navigateTo('lab'); }}>
                <div className="exam-info">
                  <h3>{exam.title}</h3>
                  <p><Calendar size={14} style={{display:'inline', marginRight:'5px', verticalAlign:'middle'}}/> {exam.date} | ⚖️ משקל: {exam.weight !== undefined ? exam.weight : 100}%</p>
                </div>
                <div className="exam-stats">
                  <div className="exam-stat-box"><strong>{exAvg}</strong><span>ממוצע מבחן</span></div>
                  <div className="exam-stat-box"><strong>{exam.students.length}</strong><span>תלמידים</span></div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-container">
      {renderCustomDialog()}
      <div className="top-nav" style={{ display: 'flex', gap: '10px' }}>
        <button className="back-btn" onClick={goBack}><ArrowRight size={18} /> חזור למסך הקודם</button>
        <button className="back-btn" onClick={goHome} style={{ border: 'none', background: 'transparent' }}><Home size={18} /> לדשבורד ראשי</button>
      </div>

      <div className="panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '15px' }}>
          <div>
            <div className="exam-title-container" style={{ display: 'flex', flexWrap: 'wrap', gap: '15px', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Pencil size={18} color="#94a3b8" />
                <input type="text" className="exam-title-input" value={currentExam.title} onChange={(e) => handleExamTitleChange(e.target.value)} title="לחץ כאן כדי לשנות את שם המבחן" />
              </div>
              
              {/* === שדה משקל המבחן החדש === */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: '#e0e7ff', padding: '4px 10px', borderRadius: '20px' }}>
                <span style={{ fontSize: '14px', color: '#4f46e5', fontWeight: 'bold' }}>משקל הציון:</span>
                <input 
                  type="number" 
                  value={currentExam.weight !== undefined ? currentExam.weight : 100} 
                  onChange={(e) => handleExamWeightChange(e.target.value)} 
                  style={{ width: '50px', padding: '2px 5px', borderRadius: '4px', border: '1px solid #c7d2fe', textAlign: 'center', background: 'white' }} 
                  title="אחוז המבחן בחישוב הממוצע (לדוגמה 20 לבוחן, 80 למבחן)"
                />
                <span style={{ fontSize: '14px', color: '#4f46e5' }}>%</span>
              </div>
            </div>
            
            <p>כיתה {activeClass?.name} | הזינו ציונים והסטטיסטיקה תתעדכן בזמן אמת</p>
          </div>
          <button className="export-btn" onClick={exportToCSV}><Download size={16} /> ייצוא ל-CSV</button>
        </div>

        <div className="progress-section">
          <div className="progress-text">
            <span><Activity size={16} style={{display:'inline', verticalAlign:'text-bottom', marginRight:'5px'}} /> התקדמות הזנה: {gradedStudentsCount} מתוך {students.length} תלמידים</span>
            <span>ממוצע מתגבש: {currentAverage}</span>
          </div>
          <div className="progress-container">
            <div className="progress-bar" style={{ width: `${students.length > 0 ? (gradedStudentsCount / students.length) * 100 : 0}%` }}></div>
          </div>
        </div>

        <div className="table-header-controls">
          <h3>רשימת תלמידים</h3>
          <select className="sort-select" value={sortMethod} onChange={(e) => setSortMethod(e.target.value)}>
            <option value="last-name">מיון: שם משפחה (א-ת)</option>
            <option value="first-name">מיון: שם פרטי (א-ת)</option>
            <option value="score-desc">מיון: ציון (מגבוה לנמוך)</option>
            <option value="score-asc">מיון: ציון (מנמוך לגבוה)</option>
          </select>
        </div>
        
        <table className="data-table">
          <thead>
            <tr>
              <th>שם התלמיד</th>
              <th>ציון / סטטוס</th>
              <th className="delete-col">פעולות</th>
            </tr>
          </thead>
          <tbody>
            {displayedStudents.map((student) => {
              const historicalAvg = getHistoricalAvg(student.id);
              const isAnomaly = historicalAvg !== null && typeof student.score === 'number' && Math.abs(student.score - historicalAvg) >= 20;

              return (
                <tr key={student.id} className={typeof student.score === 'number' && student.score < 60 ? 'at-risk' : ''}>
                  <td>
                    <input type="text" className="name-input" value={student.name} onChange={(e) => handleNameChange(student.id, e.target.value)} />
                    <div className="student-tags-container" style={{marginRight: '10px'}}>
                      {(student.tags || []).map(tag => <span key={tag} className="student-tag">{tag}</span>)}
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {typeof student.score === 'string' && student.score !== '' ? (
                        <span style={{ backgroundColor: '#fef3c7', color: '#b45309', padding: '4px 10px', borderRadius: '6px', fontSize: '14px', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '5px' }}>
                          {student.score}
                          <button onClick={() => handleScoreChange(student.id, '')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#b45309', padding: 0, fontSize: '14px' }}>✕</button>
                        </span>
                      ) : (
                        <input type="number" className={isAnomaly ? 'anomaly-warning' : ''} value={student.score} onChange={(e) => handleScoreChange(student.id, e.target.value)} min="0" max="100" placeholder="-" style={{ width: '80px' }} />
                      )}
                      <select 
                        value="" 
                        onChange={(e) => { if(e.target.value) handleScoreChange(student.id, e.target.value); }}
                        style={{ padding: '6px', border: '1px solid #cbd5e1', borderRadius: '6px', cursor: 'pointer', backgroundColor: '#f8fafc', color: '#64748b' }}
                        title="סטטוס מיוחד"
                      >
                        <option value="">⚙️</option>
                        <option value="נעדר">נעדר</option>
                        <option value="לא הגיש">לא הגיש</option>
                        <option value="פסול">פסול</option>
                      </select>
                    </div>
                    {isAnomaly && (<span className="anomaly-tooltip">⚠️ הציון חורג מממוצע התלמיד ({historicalAvg.toFixed(1)})</span>)}
                  </td>
                  <td className="delete-col">
                    <div className="action-btns">
                      <button className="profile-btn" onClick={() => setSelectedStudent(student)}><User size={18} /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <h2>מעבדת סטטיסטיקה - מיקרו</h2>
        <div className="stats-row">
          <div className="stats-card"><h3>{currentAverage}</h3><p>ממוצע המבחן הזה</p></div>
          <div className="stats-card"><h3>{stdDev}</h3><p>סטיית תקן (פיזור)</p></div>
        </div>

        <div className="alert-card">
          <h4>התראות אלגוריתם:</h4>
          {stdDev > 15 ? <p>⚠️ זיהוי: פערים גדולים בכיתה. סטיית התקן גבוהה במבחן זה.</p> : <p>✅ הכיתה הומוגנית יחסית במבחן זה, רוב התלמידים סביב הממוצע.</p>}
        </div>

        <div className="raw-summary-box">
          <h4>תצוגת סיכום הזנה (נתונים גולמיים)</h4>
          <ul>
            <li><strong>ממוצע גולמי:</strong> {currentAverage} (הממוצע החשבוני הפשוט).</li>
            <li><strong>חציון:</strong> {median} (הציון שנמצא בדיוק באמצע הרשימה).</li>
            <li><strong>טווח הציונים:</strong> {gradeRange} נקודות (המרחק בין הציון הכי גבוה להכי נמוך בכיתה).</li>
          </ul>
        </div>

        <h3>התפלגות ציונים</h3>
        <div dir="ltr" style={{ height: '300px', width: '100%' }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={displayedStudents.filter(s => typeof s.score === 'number')}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={false} />
              <YAxis domain={[0, 100]} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} cursor={{fill: '#f1f5f9'}} />
              <Bar dataKey="score" fill="#3b82f6" radius={[6, 6, 0, 0]} barSize={40} isAnimationActive={!isExporting} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      {renderStudentModal()}
    </div>
  );
}

export default function AppWrapper() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });
    return unsubscribe;
  }, []);

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("שגיאה בהתחברות:", error);
      alert("הייתה בעיה בהתחברות עם גוגל. אנא נסה שוב.");
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      window.location.reload(); 
    } catch (error) {
      console.error("שגיאה בהתנתקות:", error);
    }
  };

  if (authLoading) {
    return <div style={{textAlign: 'center', marginTop: '100px', fontSize: '24px', color: '#64748b'}}>טוען מערכת אבטחה... <Activity className="animate-spin" style={{display:'inline', marginLeft:'10px'}}/></div>;
  }

  if (!user) {
    return (
      <div className="dashboard-home" style={{textAlign: 'center', paddingTop: '100px'}}>
        <div className="kpi-icon" style={{margin: '0 auto 20px auto', width: '80px', height: '80px', backgroundColor: '#eff6ff'}}>
          <BookOpen size={40} color="#3b82f6" />
        </div>
        <h1 style={{color: '#0f172a'}}>ברוכים הבאים למערכת הניהול הפדגוגי</h1>
        <p style={{color: '#64748b', fontSize: '18px', marginBottom: '40px'}}>המערכת עברה לענן. התחברו בצורה מאובטחת כדי לגשת לכיתות שלכם.</p>
        
        <button 
          className="add-btn" 
          onClick={handleLogin} 
          style={{
            margin: '0 auto', 
            maxWidth: '300px', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            gap: '15px', 
            backgroundColor: 'white', 
            color: '#334155', 
            border: '1px solid #cbd5e1', 
            boxShadow: '0 4px 6px rgba(0,0,0,0.05)',
            padding: '12px 20px',
            fontSize: '16px'
          }}
        >
          <img src="https://www.svgrepo.com/show/475656/google-color.svg" alt="Google" style={{width: '24px'}} />
          <strong>התחברות עם חשבון Google</strong>
        </button>
      </div>
    );
  }

  return <DashboardApp user={user} handleLogout={handleLogout} />;
}