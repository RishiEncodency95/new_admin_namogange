import React, { useState, useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  getAllBanners,
  createBanner,
  updateBanner,
  deleteBanner,
} from "../../redux/slices/home-banner/bannerSlice";
import { showSuccess, showError } from "../../utils/toastService";
import { MdSchedule } from "react-icons/md";
import useRoleRights from "../../hooks/useRoleRights";
import { PageNames } from "../../utils/constants";

/* Effective status: stored status + IST schedule window */
const getEffectiveStatus = (item) => {
  if (item?.status !== "Active") return item?.status || "Inactive";
  const s = item?.schedule;
  if (!s?.start_date || !s?.end_date) return "Active";
  const now = Date.now();
  const start = new Date(`${s.start_date}T${s.start_time || "00:00"}+05:30`).getTime();
  const end = new Date(`${s.end_date}T${s.end_time || "23:59"}+05:30`).getTime();
  if (!isNaN(end) && now > end) return "Expired";
  if (!isNaN(start) && now < start) return "Scheduled";
  return "Active";
};

const STATUS_STYLES = {
  Active: "bg-green-100 text-green-700",
  Scheduled: "bg-yellow-100 text-yellow-700",
  Expired: "bg-gray-200 text-gray-600",
  Inactive: "bg-red-100 text-red-700",
};

const HomeBanner = () => {
  const dispatch = useDispatch();
  const { banners, loading } = useSelector((state) => state.banner);
  // console.log("banners", banners);
  const fileInputRef = useRef(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  /* ===== FORM STATE ===== */
  const [formData, setFormData] = useState({
    _id: null,
    title: "",
    alt_text: "",
    link: "",
    image: null,
    imagePreview: "",
    status: "Active",
    created_by: "",
    updated_by: "",
    schedule: null,
  });
  const [schedule, setSchedule] = useState({
    startDate: "",
    startTime: "",
    endDate: "",
    endTime: "",
  });
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [error, setError] = useState("");
  const authUser = JSON.parse(sessionStorage.getItem("user"));

  const handleScheduleChange = (e) => {
    const { name, value } = e.target;
    setSchedule((prev) => ({ ...prev, [name]: value }));
  };
  const handleSaveSchedule = async () => {
    if (
      !schedule.startDate ||
      !schedule.startTime ||
      !schedule.endDate ||
      !schedule.endTime
    ) {
      showError("Please fill all schedule fields");
      return;
    }

    const startsAt = new Date(`${schedule.startDate}T${schedule.startTime}+05:30`);
    const endsAt = new Date(`${schedule.endDate}T${schedule.endTime}+05:30`);
    if (
      !Number.isFinite(startsAt.getTime()) ||
      !Number.isFinite(endsAt.getTime()) ||
      endsAt <= startsAt
    ) {
      showError("Schedule end must be after the start date and time");
      return;
    }

    const saved = await saveBanner({
      start_date: schedule.startDate,
      start_time: schedule.startTime,
      end_date: schedule.endDate,
      end_time: schedule.endTime,
    });
    if (saved) setShowScheduleModal(false);
  };

  /* ===== PAGINATION STATE ===== */
  const itemsPerPage = 10;
  const [currentPage, setCurrentPage] = useState(1);

  /* ===== FETCH DATA ===== */
  useEffect(() => {
    dispatch(getAllBanners());
  }, [dispatch]);

  // Get permissions for the current user on "Home Banner" page
  const { canWrite, canDelete, isFormDisabled } = useRoleRights(
    PageNames.HOME_BANNER,
  );

  const handleChange = (e) => {
    const { name, value, files } = e.target;

    if (name === "image" && files?.[0]) {
      const file = files[0];

      const maxSize = 10 * 1024 * 1024;

      if (file.size > maxSize) {
        showError("Image size must be less than 10MB");
        setError("Image must be less than 10MB");
        e.target.value = "";
        setFormData({ ...formData, image: null, imagePreview: "" });
        return;
      } else {
        setError("");
      }

      setFormData({
        ...formData,
        image: file,
        imagePreview: URL.createObjectURL(file),
      });
    } else {
      setFormData({ ...formData, [name]: value });
    }
  };

  const resetForm = () => {
    setFormData({
      _id: null,
      title: "",
      alt_text: "",
      link: "",
      image: null,
      imagePreview: "",
      status: "Active",
      created_by: "",
      updated_by: "",
      schedule: null,
    });
    setSchedule({
      startDate: "",
      startTime: "",
      endDate: "",
      endTime: "",
    });
    setIsEdit(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDelete = (id) => {
    const currentUserId = authUser?.id || null;
    // console.log("delete,,,", currentUserId);
    dispatch(deleteBanner({ id: id, user_id: currentUserId })).then(() => {
      showSuccess("Banner deleted successfully ");
      dispatch(getAllBanners());
    });
  };

  const saveBanner = async (bannerSchedule = formData.schedule) => {
    if (isSubmitting || isFormDisabled) return false;

    if (!formData.title?.trim()) {
      showError("Title is required.");
      return false;
    }
    if (!formData.link?.trim()) {
      showError("Redirect Link is required.");
      return false;
    }
    if (!formData.alt_text?.trim()) {
      showError("Image Alt is required.");
      return false;
    }
    if (!isEdit && !formData.image) {
      showError("Banner Image is required.");
      return false;
    }
    setIsSubmitting(true);

    const dataToSend = new FormData();
    dataToSend.append("title", formData.title);
    dataToSend.append("alt_text", formData.alt_text);
    dataToSend.append("link", formData.link);
    dataToSend.append("status", formData.status);
    if (formData.image instanceof File) {
      dataToSend.append("image", formData.image);
    }
    if (bannerSchedule) {
      dataToSend.append("schedule", JSON.stringify(bannerSchedule));
    }
    // const currentUserName = "66ec23d89309636c42738591";
    const currentUserId = authUser?.id || null;
    const currentUserName = authUser?.username || "";

    try {
      if (isEdit) {
        dataToSend.append("updated_by", currentUserName);
        dataToSend.append("user_id", currentUserId);
        await dispatch(
          updateBanner({ id: formData._id, formData: dataToSend }),
        ).unwrap();
        showSuccess("Banner updated successfully ✅");
      } else {
        dataToSend.append("created_by", currentUserName);
        dataToSend.append("updated_by", currentUserName);
        dataToSend.append("user_id", currentUserId);
        await dispatch(createBanner(dataToSend)).unwrap();
        showSuccess("Banner added successfully ");
      }

      resetForm();
      setCurrentPage(1);
      try {
        await dispatch(getAllBanners()).unwrap();
      } catch {
        showError("Banner saved, but the list could not be refreshed. Please reload the page.");
      }
      return true;
    } catch (err) {
      console.error(err);
      showError(typeof err === "string" ? err : err?.message || "Unable to save banner. Please try again.");
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await saveBanner();
  };

  /* ===== PAGINATION LOGIC ===== */
  const totalPages = Math.ceil((banners?.length || 0) / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentData = banners?.slice(startIndex, endIndex) || [];

  const getPageNumbers = () => {
    const pages = [];
    const maxVisible = 3;

    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      for (let i = 1; i <= maxVisible; i++) pages.push(i);
      pages.push("...");
      pages.push(totalPages);
    }
    return pages;
  };

  return (
    <div className="">
      {/* ================= HEADER ================= */}
      <div
        className="relative overflow-hidden shadow-sm border border-gray-200 h-25 
bg-gradient-to-r from-orange-400 via-cyan-400 to-blue-300"
      >
        {/* Overlay */}
        <div className="absolute inset-0 bg-white/10"></div>

        {/* Content */}
        <div className="relative flex justify-center items-center px-6 py-4 h-25">
          <div className="flex items-center gap-4">
            <div className="flex flex-col text-center">
              <h2 className="text-xl font-semibold text-gray-700 text-center">
                {" "}
                Home Banner Management
              </h2>
              <p className="text-sm text-gray-600">
                Add or update homepage banner content including title, image,
                link and status.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3 p-5">
        {/* ================= FORM ================= */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <h3 className="text-base font-medium text-gray-800">
            {isEdit ? "Update Banner" : "Add New Banner"}
          </h3>
          <div className="bg-gray-50 border-b my-2  border-gray-200" />
          <form
            onSubmit={handleSubmit}
            className={`grid grid-cols-1 md:grid-cols-3 gap-3 ${isFormDisabled ? "opacity-60 pointer-events-none" : ""}`}
          >
            {/* TITLE */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Banner Title <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="title"
                value={formData.title}
                onChange={handleChange}
                placeholder="Enter banner title"
                className="w-full border border-gray-300 rounded px-3 py-1 text-sm outline-none focus:ring-1 focus:ring-blue-500"
                disabled={isFormDisabled}
                required
              />
            </div>

            {/* LINK */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Redirect Link <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="link"
                value={formData.link}
                onChange={handleChange}
                placeholder="https://example.com"
                required
                className="w-full border border-gray-300 rounded px-3 py-1 text-sm outline-none focus:ring-1 focus:ring-blue-500"
                disabled={isFormDisabled}
              />
            </div>

            {/* IMAGE */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Banner Image <span>(size: 1440x530)</span>
                <span className="text-red-500">*</span>
              </label>
              <div className="w-full">
                <input
                  type="file"
                  ref={fileInputRef}
                  name="image"
                  onChange={handleChange}
                  disabled={isFormDisabled}
                  className=" w-full text-sm  text-gray-600 border border-gray-300 rounded cursor-pointer  bg-gray-50
      file:mr-4 
      file:py-1 
      file:px-4
      file:rounded
      file:border-0
      file:text-sm
      file:font-semibold
      file:bg-blue-50
      file:text-blue-700
      hover:file:bg-blue-100
      disabled:opacity-50
    "
                />
                {error && <p className="text-red-500 text-xs mt-1">{error}</p>}

                {/* Image Preview Section */}
                {formData.imagePreview && (
                  <div className="mt-3 p-1 border rounded bg-gray-50 inline-block shadow-sm">
                    <img
                      src={formData.imagePreview}
                      alt="Preview"
                      className="h-24 w-auto object-cover rounded"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* ALT TEXT  */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Image Alt
              </label>
              <input
                type="text"
                name="alt_text"
                value={formData.alt_text}
                onChange={handleChange}
                placeholder="Enter image alt text"
                className="w-full border border-gray-300 rounded px-3 py-1 text-sm outline-none focus:ring-1 focus:ring-blue-500"
                disabled={isFormDisabled}
                required
              />
            </div>

            {/* STATUS */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Status <span className="text-red-500">*</span>
              </label>
              <select
                name="status"
                value={formData?.status}
                onChange={handleChange}
                className="w-full border border-gray-300 rounded px-3 py-1 text-sm outline-none"
                disabled={isFormDisabled}
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            {/* ACTION BUTTONS */}
            <div className="md:col-span-1 flex justify-end gap-5 mt-6">
              {/* Schedule BUTTON */}
              <button
                type="button"
                onClick={() => setShowScheduleModal(true)}
                disabled={isSubmitting || isFormDisabled}
                className={`px-5 py-1 text-sm text-white border border-gray-300 rounded bg-blue-500 hover:bg-blue-600 ${isSubmitting ? "opacity-50 cursor-not-allowed" : ""
                  }`}
              >
                Schedule
              </button>

              <button
                type="submit"
                disabled={isSubmitting || isFormDisabled}
                className={`px-6 py-1 text-sm rounded text-white ${isEdit
                    ? "bg-blue-600 hover:bg-blue-700"
                    : "bg-green-600 hover:bg-green-700"
                  } ${isSubmitting ? "opacity-50 cursor-not-allowed" : ""}`}
              >
                {isSubmitting
                  ? "Processing..."
                  : isEdit
                    ? "Update "
                    : "Add Banner"}{" "}
              </button>

              {/* CANCEL BUTTON */}
              <button
                type="button"
                onClick={resetForm}
                disabled={isSubmitting || isFormDisabled}
                className={`px-5 py-1 text-sm border border-gray-300 rounded hover:bg-gray-100 ${isSubmitting ? "opacity-50 cursor-not-allowed" : ""
                  }`}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>

        {/* ================= TABLE ================= */}
        <div className="relative overflow-x-auto bg-white shadow-sm rounded-lg border border-gray-200">
          <div className="px-5 py-2 border-b bg-gray-200 border-gray-200">
            <h3 className="text-base font-medium text-gray-800">Banner List</h3>
          </div>

          <table className="w-full text-sm text-left text-gray-600">
            <thead className="bg-gray-50 border-b  border-gray-200">
              <tr>
                <th className="px-4 py-3 font-medium">S.No</th>
                <th className="px-4 py-3 font-medium">Banner Title</th>
                <th className="px-4 py-3 font-medium">Redirect Link</th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">
                  Banner Image
                </th>{" "}
                <th className="px-4 py-3 font-medium">Image Alt</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Schedule (IST)</th>
                {(canWrite || canDelete) && (
                  <th className="px-4 py-3 font-medium">Action</th>
                )}
              </tr>
            </thead>

            <tbody>
              {loading && banners?.length === 0 ? (
                <tr>
                  <td colSpan={canWrite || canDelete ? 8 : 7} className="text-center py-4">
                    Loading...
                  </td>
                </tr>
              ) : (
                currentData.map((item, index) => (
                  <tr
                    key={item._id}
                    className="border-b border-gray-200 hover:bg-gray-50"
                  >
                    <td className="px-4 py-3">{startIndex + index + 1}.</td>
                    <td className="px-4 py-3 font-medium">{item?.title}</td>
                    <td className="px-4 py-3 text-blue-600 underline">
                      {item?.link}
                    </td>
                    <td className="px-4 py-3">
                      <img
                        src={item?.image || "/placeholder.png"}
                        alt={item?.alt_text || "Banner"}
                        className="h-10 w-14 object-fit rounded border border-gray-300"
                      />
                    </td>
                    <td className="px-4 py-3">{item?.alt_text}</td>
                    <td className="px-4 py-3">
                      {(() => {
                        const effective = getEffectiveStatus(item);
                        return (
                          <span
                            className={`px-3 py-1 text-xs rounded-full font-medium ${STATUS_STYLES[effective] || STATUS_STYLES.Inactive}`}
                          >
                            {effective}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {item.schedule?.start_date && item.schedule?.end_date ? (
                        <div className="space-y-1 text-xs">
                          <p>From: {item.schedule.start_date} {item.schedule.start_time}</p>
                          <p>Until: {item.schedule.end_date} {item.schedule.end_time}</p>
                        </div>
                      ) : (
                        <span className="text-gray-400">Not scheduled</span>
                      )}
                    </td>
                    {(canWrite || canDelete) && (
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-6">
                          {canWrite && (
                            <button
                              className="relative text-sm text-green-600 transition
after:absolute after:left-0 after:-bottom-0.5
after:h-[1.5px] after:w-0 after:bg-green-600
after:transition-all after:duration-300
hover:after:w-full"
                              onClick={() => {
                                setFormData({
                                  _id: item._id,
                                  title: item.title,
                                  alt_text: item.alt_text || item.title,
                                  link: item.link,
                                  status: item.status,
                                  image: null, // 👈 IMPORTANT
                                  created_by: item.created_by,
                                  updated_by: item.updated_by,
                                  imagePreview: item.image, // 👈 preview ke liye
                                  schedule: item.schedule,
                                });
                                if (item.schedule) {
                                  setSchedule({
                                    startDate: item.schedule.start_date || "",
                                    startTime: item.schedule.start_time || "",
                                    endDate: item.schedule.end_date || "",
                                    endTime: item.schedule.end_time || "",
                                  });
                                } else {
                                  setSchedule({
                                    startDate: "",
                                    startTime: "",
                                    endDate: "",
                                    endTime: "",
                                  });
                                }
                                setIsEdit(true);
                                window.scrollTo({ top: 0, behavior: "smooth" });
                              }}
                            >
                              Edit
                            </button>
                          )}

                          {canDelete && (
                            <button
                              className="relative text-sm text-red-600 transition
after:absolute after:left-0 after:-bottom-0.5
after:h-[1.5px] after:w-0 after:bg-red-600
after:transition-all after:duration-300
hover:after:w-full"
                              onClick={() => handleDelete(item._id)}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {/* ================= PAGINATION ================= */}
          <div className="flex justify-between items-center p-4">
            <span className="text-sm text-gray-500">
              Showing {startIndex + 1}–
              {Math.min(endIndex, banners?.length || 0)} of{" "}
              {banners?.length || 0}
            </span>

            <div className="flex space-x-1">
              <button
                onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                disabled={currentPage === 1}
                className="px-3 h-8 text-gray-600 border border-gray-300 hover:bg-gray-50 rounded-l-lg"
              >
                Prev
              </button>

              {getPageNumbers().map((p, i) =>
                p === "..." ? (
                  <span key={i} className="px-3 h-8 border">
                    …
                  </span>
                ) : (
                  <button
                    key={p}
                    onClick={() => setCurrentPage(p)}
                    className={`px-3 h-8 border border-gray-300 hover:bg-gray-50 ${currentPage === p
                        ? "bg-blue-50 text-blue-600 font-semibold"
                        : ""
                      }`}
                  >
                    {p}
                  </button>
                ),
              )}

              <button
                onClick={() =>
                  setCurrentPage((p) => Math.min(p + 1, totalPages))
                }
                disabled={currentPage === totalPages}
                className="px-3 h-8 text-gray-600 border border-gray-300 hover:bg-gray-50 rounded-r-lg"
              >
                Next
              </button>
            </div>
          </div>
        </div>
        {showScheduleModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" role="dialog" aria-modal="true" aria-labelledby="schedule-banner-title">
            <div className="bg-white rounded-lg w-full max-w-lg shadow-lg">
              {/* Header */}
              <div className="px-5 py-3 border-b border-gray-200 flex items-center gap-2">
                <MdSchedule className="text-blue-600 text-xl" />
                <h3 id="schedule-banner-title" className="text-lg font-normal text-gray-800">
                  Schedule Banner
                </h3>
              </div>

              {/* Body */}
              <p className="px-5 pt-4 text-sm text-gray-600">
                All times are in India Standard Time (IST). Save will {isEdit ? "update" : "create"} the banner with this schedule and show it in the banner list.
              </p>
              <div className="p-5 space-y-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    name="startDate"
                    value={schedule.startDate}
                    onChange={handleScheduleChange}
                    className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    name="startTime"
                    value={schedule.startTime}
                    onChange={handleScheduleChange}
                    className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    name="endDate"
                    value={schedule.endDate}
                    onChange={handleScheduleChange}
                    className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    End Time
                  </label>
                  <input
                    type="time"
                    name="endTime"
                    value={schedule.endTime}
                    onChange={handleScheduleChange}
                    className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Footer */}
              <div className="flex justify-end gap-3 px-5 py-3  border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(false)}
                  disabled={isSubmitting}
                  className="px-4 py-1.5 text-sm border rounded hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveSchedule}
                  disabled={isSubmitting || isFormDisabled}
                  className="px-5 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
                >
                  {isSubmitting ? "Saving..." : "Save Banner"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default HomeBanner;
