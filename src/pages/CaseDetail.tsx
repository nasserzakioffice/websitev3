import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { CaseWithClient, Session, CaseFile } from '../types/database';
import { ArrowLeft, Calendar, FileText, Upload, Download, Trash2, Plus } from 'lucide-react';
import { SessionModal } from '../components/SessionModal';

export function CaseDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [caseData, setCaseData] = useState<CaseWithClient | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [files, setFiles] = useState<CaseFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [sessionModalOpen, setSessionModalOpen] = useState(false);

  useEffect(() => {
    if (user && id) {
      loadCaseDetails();
    }
  }, [user, id]);

  const loadCaseDetails = async () => {
    if (!user || !id) return;

    try {
      const [caseRes, sessionsRes, filesRes] = await Promise.all([
        supabase
          .from('cases')
          .select('*, clients(*)')
          .eq('id', id)
          .eq('user_id', user.id)
          .maybeSingle(),
        supabase
          .from('sessions')
          .select('*')
          .eq('case_id', id)
          .eq('user_id', user.id)
          .order('scheduled_date', { ascending: false }),
        supabase
          .from('case_files')
          .select('*')
          .eq('case_id', id)
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
      ]);

      if (caseRes.error) throw caseRes.error;
      setCaseData(caseRes.data as CaseWithClient);
      setSessions(sessionsRes.data || []);
      setFiles(filesRes.data || []);
    } catch (error) {
      console.error('Error loading case details:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !e.target.files[0] || !user || !id) return;

    const file = e.target.files[0];
    setUploading(true);

    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}/${id}/${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('case-files')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      const { error: dbError } = await supabase
        .from('case_files')
        .insert([
          {
            user_id: user.id,
            case_id: id,
            filename: file.name,
            file_path: fileName,
            file_type: file.type,
            file_size: file.size,
            category: 'Document',
          },
        ]);

      if (dbError) throw dbError;

      loadCaseDetails();
    } catch (error) {
      console.error('Error uploading file:', error);
      alert('Failed to upload file');
    } finally {
      setUploading(false);
    }
  };

  const handleFileDelete = async (fileId: string, filePath: string) => {
    if (!confirm('Are you sure you want to delete this file?')) return;

    try {
      const { error: storageError } = await supabase.storage
        .from('case-files')
        .remove([filePath]);

      if (storageError) throw storageError;

      const { error: dbError } = await supabase
        .from('case_files')
        .delete()
        .eq('id', fileId);

      if (dbError) throw dbError;

      setFiles(files.filter((f) => f.id !== fileId));
    } catch (error) {
      console.error('Error deleting file:', error);
      alert('Failed to delete file');
    }
  };

  const handleFileDownload = async (filePath: string, filename: string) => {
    try {
      const { data, error } = await supabase.storage
        .from('case-files')
        .download(filePath);

      if (error) throw error;

      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Error downloading file:', error);
      alert('Failed to download file');
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-slate-900"></div>
      </div>
    );
  }

  if (!caseData) {
    return (
      <div className="text-center py-12">
        <p className="text-slate-600">Case not found</p>
        <Link to="/cases" className="mt-4 inline-block text-slate-900 hover:underline">
          Back to cases
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/cases"
          className="inline-flex items-center space-x-2 text-slate-600 hover:text-slate-900 mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Cases</span>
        </Link>

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
          <h1 className="text-3xl font-bold text-slate-900 mb-4">{caseData.title}</h1>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div>
              <span className="font-medium text-slate-700">Case Number:</span>
              <span className="ml-2 text-slate-600">{caseData.case_number}</span>
            </div>
            <div>
              <span className="font-medium text-slate-700">Status:</span>
              <span className="ml-2 text-slate-600">{caseData.status}</span>
            </div>
            <div>
              <span className="font-medium text-slate-700">Type:</span>
              <span className="ml-2 text-slate-600">{caseData.case_type}</span>
            </div>
            <div>
              <span className="font-medium text-slate-700">Client:</span>
              <span className="ml-2 text-slate-600">{caseData.clients.name}</span>
            </div>
            <div>
              <span className="font-medium text-slate-700">Opened:</span>
              <span className="ml-2 text-slate-600">
                {new Date(caseData.opened_date).toLocaleDateString()}
              </span>
            </div>
            {caseData.closed_date && (
              <div>
                <span className="font-medium text-slate-700">Closed:</span>
                <span className="ml-2 text-slate-600">
                  {new Date(caseData.closed_date).toLocaleDateString()}
                </span>
              </div>
            )}
          </div>

          {caseData.description && (
            <div className="mt-4">
              <span className="font-medium text-slate-700">Description:</span>
              <p className="mt-2 text-slate-600">{caseData.description}</p>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-slate-900 flex items-center">
              <Calendar className="w-5 h-5 mr-2" />
              Sessions
            </h2>
            <button
              onClick={() => setSessionModalOpen(true)}
              className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>

          {sessions.length === 0 ? (
            <p className="text-slate-600 text-center py-8">No sessions scheduled</p>
          ) : (
            <div className="space-y-3">
              {sessions.map((session) => (
                <div key={session.id} className="p-3 border border-slate-200 rounded-lg">
                  <p className="font-medium text-slate-900">{session.title}</p>
                  <p className="text-sm text-slate-600">{session.session_type}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {new Date(session.scheduled_date).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-slate-900 flex items-center">
              <FileText className="w-5 h-5 mr-2" />
              Files
            </h2>
            <label className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer">
              <Upload className="w-5 h-5" />
              <input
                type="file"
                onChange={handleFileUpload}
                disabled={uploading}
                className="hidden"
              />
            </label>
          </div>

          {files.length === 0 ? (
            <p className="text-slate-600 text-center py-8">No files uploaded</p>
          ) : (
            <div className="space-y-3">
              {files.map((file) => (
                <div key={file.id} className="flex items-center justify-between p-3 border border-slate-200 rounded-lg">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-slate-900 truncate">{file.filename}</p>
                    <p className="text-xs text-slate-500">{formatFileSize(file.file_size)}</p>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => handleFileDownload(file.file_path, file.filename)}
                      className="p-1 text-slate-400 hover:text-slate-600"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleFileDelete(file.id, file.file_path)}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {sessionModalOpen && (
        <SessionModal
          caseId={id!}
          session={null}
          onClose={() => {
            setSessionModalOpen(false);
            loadCaseDetails();
          }}
        />
      )}
    </div>
  );
}
