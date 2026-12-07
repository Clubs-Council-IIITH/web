"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import dayjs, { isDayjs } from "dayjs";
import {
  isValidPhoneNumber,
  parsePhoneNumberWithError,
} from "libphonenumber-js";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";

import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Fade,
  FormControl,
  FormHelperText,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import { DateTimePicker } from "@mui/x-date-pickers";
import { renderTimeViewClock } from "@mui/x-date-pickers/timeViewRenderers";

import { useAuth } from "components/AuthProvider";
import ConfirmDialog from "components/ConfirmDialog";
import EventBudget from "components/events/EventBudget";
import FileUpload from "components/FileUpload";
import Icon from "components/Icon";
import MemberListItem from "components/members/MemberListItem";
import { useToast } from "components/Toast";
import { uploadImageFile } from "utils/files";

import { getActiveClubIds } from "actions/clubs/ids/server_action";
import { createEventReportAction } from "actions/events/report/create/server_action";
import { editEventReportAction } from "actions/events/report/edit/server_action";
import { currentMembersAction } from "actions/members/current/server_action";
import { getFullUser } from "actions/users/get/full/server_action";
import { saveUserPhone } from "actions/users/save/phone/server_action";

const PrizesType = {
  win_certificates: "win_certificates",
  participation_certificates: "participation_certificates",
  cash_prizes: "cash_prizes",
  vouchers: "vouchers",
  medals: "medals",
  others: "others",
};
const admin_roles = ["cc", "slo"];

export default function EventReportForm({
  id = null,
  defaultValues = {},
  defaultReportValues = {},
  action = "log",
}) {
  const router = useRouter();
  const { user } = useAuth();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const [loading, setLoading] = useState(false);
  const [cancelDialog, setCancelDialog] = useState(false);
  const [clubs, setClubs] = useState([]);
  const [hasPhone, setHasPhone] = useState(true);

  const { triggerToast } = useToast();

  useEffect(() => {
    const fetchClubs = async () => {
      const res = await getActiveClubIds();
      if (res.ok) {
        setClubs(res.data);
      } else {
        triggerToast({
          title: "Unable to fetch clubs",
          messages: res.error.messages,
          severity: "error",
        });
      }
    };
    fetchClubs();
  }, []);

  const { control, handleSubmit, watch, setValue } = useForm({
    defaultValues: {
      ...defaultValues,
      ...defaultReportValues,
      photo1: defaultReportValues?.photos?.[0] || null,
      photo2: defaultReportValues?.photos?.[1] || null,
    },
  });

  const prizesInput = watch("prizes");

  const [allocatedBudgetRows, setAllocatedBudgetRows] = useState(() => {
    if (defaultReportValues?.allocatedBudgetBreakdown?.length > 0) {
      return defaultReportValues.allocatedBudgetBreakdown.map((item, idx) => {
        const match = defaultValues?.budget?.find(
          (b) => b.description === item.description,
        );
        return {
          id: idx,
          description: item.description,
          amount: match ? match.amount : 0,
          advance: match ? match.advance : false,
          allocatedAmount: item.allocatedAmount,
          isOriginal: !!match,
        };
      });
    } else {
      return (
        defaultValues?.budget?.map((item, idx) => ({
          id: idx,
          description: item.description,
          amount: item.amount,
          advance: item.advance,
          allocatedAmount: item.amount,
          isOriginal: true,
        })) || []
      );
    }
  });

  useEffect(() => {
    // Update the form's value whenever local rows change
    setValue(
      "allocatedBudgetBreakdown",
      allocatedBudgetRows.map((r) => ({
        description: r.description,
        allocatedAmount: r.allocatedAmount,
      })),
    );
  }, [allocatedBudgetRows, setValue]);

  const submitHandlers = {
    log: console.log,
    create: async (data) => {
      setLoading(true);
      let res = await createEventReportAction(data);

      if (res.ok) {
        triggerToast({
          title: "Success!",
          messages: [
            "Event Report Created Successfully. You can edit it within 2 days of submission.",
          ],
          severity: "success",
        });
        router.push(`/manage/events/${id}/report`);
      } else {
        triggerToast({
          ...res.error,
          severity: "error",
        });
      }
      setLoading(false);
    },
    edit: async (data) => {
      setLoading(true);
      let res = await editEventReportAction(data);

      if (res.ok) {
        triggerToast({
          title: "Success!",
          messages: ["Event Report Successfully Updated."],
          severity: "success",
        });
        router.push(`/manage/events/${id}/report`);
      } else {
        triggerToast({
          ...res.error,
          severity: "error",
        });
      }
      setLoading(false);
    },
    phone: async (data) => {
      let res = await saveUserPhone(data);

      if (!res.ok) {
        // show error toast
        triggerToast({
          ...res.error,
          severity: "error",
        });

        return false;
      }

      return true;
    },
  };

  async function getFileSignature(file) {
    if (typeof window !== "undefined" && window.crypto?.subtle) {
      const buffer = await file.arrayBuffer();
      const hashBuffer = await window.crypto.subtle.digest("SHA-256", buffer);
      return Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
    return `${file.name}:${file.size}:${file.lastModified}`;
  }

  async function resolvePhotoField(fieldValue, eventId, index) {
    if (typeof fieldValue === "string" && fieldValue.trim()) {
      return fieldValue.trim();
    }
    if (Array.isArray(fieldValue) && fieldValue.length > 0) {
      if (typeof fieldValue[0] === "string" && fieldValue[0].trim()) {
        return fieldValue[0].trim();
      }
      return await uploadImageFile(
        fieldValue[0],
        `event_report_${eventId}_photo${index}_${Date.now()}`,
        0.3,
      );
    }
    return null;
  }

  async function onSubmit(formData) {
    setLoading(true);
    try {
      const hasPhoto1 =
        (typeof formData.photo1 === "string" && formData.photo1.trim()) ||
        (Array.isArray(formData.photo1) && formData.photo1.length > 0);
      const hasPhoto2 =
        (typeof formData.photo2 === "string" && formData.photo2.trim()) ||
        (Array.isArray(formData.photo2) && formData.photo2.length > 0);

      if (!hasPhoto1 || !hasPhoto2) {
        triggerToast({
          title: "Photos Required",
          messages: ["Please upload both required event photos."],
          severity: "error",
        });
        setLoading(false);
        return;
      }

      const file1 =
        Array.isArray(formData.photo1) && formData.photo1[0] instanceof File
          ? formData.photo1[0]
          : null;
      const file2 =
        Array.isArray(formData.photo2) && formData.photo2[0] instanceof File
          ? formData.photo2[0]
          : null;

      if (file1 && file2) {
        const sameName =
          file1.name.trim().toLowerCase() === file2.name.trim().toLowerCase();
        const [sig1, sig2] = await Promise.all([
          getFileSignature(file1),
          getFileSignature(file2),
        ]);
        if (sameName || sig1 === sig2) {
          triggerToast({
            title: "Duplicate Photos",
            messages: [
              "Please upload two different event photos (duplicate filename or image detected).",
            ],
            severity: "error",
          });
          setLoading(false);
          return;
        }
      }

      const [photo1Url, photo2Url] = await Promise.all([
        resolvePhotoField(formData.photo1, id, 1),
        resolvePhotoField(formData.photo2, id, 2),
      ]);

      if (!photo1Url || !photo2Url || photo1Url === photo2Url) {
        triggerToast({
          title: "Invalid Photos",
          messages: ["Two distinct event photos are required."],
          severity: "error",
        });
        setLoading(false);
        return;
      }

      const reportData = {
        eventid: id,
        summary: formData.eventSummary,
        attendance: parseInt(formData.actualAttendance, 0),
        externalAttendance: parseInt(formData.actualExternalAttendance, null),
        allocatedBudget:
          formData.allocatedBudgetBreakdown?.reduce(
            (acc, curr) => acc + (parseFloat(curr.allocatedAmount) || 0),
            0,
          ) || null,
        allocatedBudgetBreakdown:
          formData.allocatedBudgetBreakdown?.map((b) => ({
            description: b.description,
            allocatedAmount: parseFloat(b.allocatedAmount || 0),
          })) || [],
        prizes: formData.prizes || [],
        prizesBreakdown: formData.prizesBreakdown || "N/A",
        winners: formData.winnersDetails || "N/A",
        photosLink: formData.mediaLink,
        photos: [photo1Url, photo2Url],
        feedbackCc: formData.feedback || "N/A",
        feedbackCollege: formData.feedback || "N/A",
        submittedBy: formData.submittedBy,
        submittedTime: new Date().toISOString(),
      };
      if (!hasPhone && formData.submittedBy_phone) {
        const phoneData = {
          uid: formData.submittedBy,
          phone: formData.submittedBy_phone,
        };
        let phoneReturn = submitHandlers["phone"](phoneData);
        if (!phoneReturn) {
          setLoading(false);
          return;
        }
      }
      await submitHandlers[action](reportData);
    } catch (error) {
      triggerToast({
        title: "Submission Failed",
        messages: [error.message],
        severity: "error",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <Grid
        container
        spacing={4}
        sx={{
          alignItems: "flex-start",
        }}
      >
        <Grid
          container
          spacing={3}
          size={{
            xs: 12,
            md: 7,
            xl: 8,
          }}
        >
          <Grid container spacing={3}>
            <Grid
              container
              size={12}
              sx={{ display: "flex", justifyContent: "space-between" }}
            >
              <Typography
                variant="subtitle2"
                gutterBottom
                sx={{
                  textTransform: "uppercase",
                  color: "text.secondary",
                  mb: 2,
                }}
              >
                Details
              </Typography>
            </Grid>
            <Grid size={12}>
              <TextField
                label="Name"
                value={defaultValues?.name}
                disabled
                fullWidth
              />
            </Grid>
            <Grid
              sx={{
                mt: 2,
              }}
              size={12}
            >
              <Grid container spacing={2}>
                <Grid
                  size={{
                    xs: 12,
                    md: 6,
                    xl: 6,
                  }}
                >
                  <DateTimePicker
                    label="Starts Date"
                    viewRenderers={{
                      hours: renderTimeViewClock,
                      minutes: renderTimeViewClock,
                      seconds: renderTimeViewClock,
                    }}
                    sx={{ width: "100%" }}
                    value={
                      defaultValues?.datetimeperiod[0] instanceof Date &&
                      !isDayjs(defaultValues?.datetimeperiod[0])
                        ? dayjs(defaultValues?.datetimeperiod[0])
                        : defaultValues?.datetimeperiod[0]
                    }
                    disabled
                    format="DD/MM/YYYY hh:mm A"
                  />
                </Grid>
                <Grid
                  size={{
                    xs: 12,
                    md: 6,
                    xl: 6,
                  }}
                >
                  <DateTimePicker
                    label="End Date"
                    viewRenderers={{
                      hours: renderTimeViewClock,
                      minutes: renderTimeViewClock,
                      seconds: renderTimeViewClock,
                    }}
                    sx={{ width: "100%" }}
                    value={
                      defaultValues?.datetimeperiod[1] instanceof Date &&
                      !isDayjs(defaultValues?.datetimeperiod[1])
                        ? dayjs(defaultValues?.datetimeperiod[1])
                        : defaultValues?.datetimeperiod[1]
                    }
                    disabled
                    format="DD/MM/YYYY hh:mm A"
                  />
                </Grid>
              </Grid>
            </Grid>
            <Grid
              sx={{
                mt: 2,
              }}
              size={12}
            >
              <FormControl fullWidth disabled>
                <InputLabel>Organized By</InputLabel>
                <Select
                  value={[
                    defaultValues?.clubid,
                    ...(defaultValues?.collabclubs || []),
                  ].filter(Boolean)} // Ensure the value is an array
                  multiple
                  renderValue={(selected) => {
                    return (
                      <Box
                        sx={{
                          display: "flex",
                          flexWrap: "wrap",
                          gap: 0.5,
                        }}
                      >
                        {selected
                          .map(
                            (clubId) =>
                              clubs.find((club) => club.cid === clubId)?.name,
                          )
                          .filter(Boolean)
                          .map((clubName) => (
                            <Chip key={clubName} label={clubName} />
                          )) || "N/A"}
                      </Box>
                    );
                  }}
                ></Select>
              </FormControl>
            </Grid>
            <Grid
              sx={{
                mt: 2,
              }}
              size={12}
            >
              <Controller
                name="eventSummary"
                control={control}
                defaultValue={defaultReportValues?.summary}
                rules={{
                  required: "Summary of the Event is required!",
                  maxLength: {
                    value: 5000,
                    message:
                      "Event description must be at most 5000 characters long!",
                  },
                }}
                render={({ field, fieldState: { error, invalid } }) => (
                  <TextField
                    {...field}
                    label="Summary of the Event*"
                    multiline
                    rows={7}
                    fullWidth
                    autoComplete="off"
                    error={invalid}
                    helperText={error?.message}
                    variant="outlined"
                  />
                )}
              />
            </Grid>
            <Grid
              sx={{
                mt: 2,
              }}
              size={12}
            >
              <Controller
                name="mediaLink"
                control={control}
                defaultValue={defaultReportValues?.photosLink}
                rules={{
                  required: "Photos/Videos Link is required!",
                  pattern: {
                    value:
                      /https?:\/\/(www\.)?[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_\+.~#?&//=]*)/,
                    message: "Invalid link format. Please enter a valid link.",
                  },
                }}
                render={({ field, fieldState: { error, invalid } }) => (
                  <TextField
                    {...field}
                    label="Photos/Videos Link*"
                    type="url"
                    fullWidth
                    error={invalid}
                    helperText={error?.message}
                    autoComplete="off"
                  />
                )}
              />
            </Grid>
            <Grid size={12} sx={{ mt: 2 }}>
              <FileUpload
                type="image"
                name="photo1"
                label="Event Photo 1*"
                control={control}
                maxFiles={1}
                maxSizeMB={20}
                warnSizeMB={0.3}
                shape="square"
              />
            </Grid>
            <Grid size={12} sx={{ mt: 2 }}>
              <FileUpload
                type="image"
                name="photo2"
                label="Event Photo 2*"
                control={control}
                maxFiles={1}
                maxSizeMB={20}
                warnSizeMB={0.3}
                shape="square"
              />
            </Grid>
            <Grid size={12} sx={{ mt: 2 }}>
              <Box sx={{ mb: 2 }}>
                <Typography
                  variant="subtitle2"
                  gutterBottom
                  sx={{ color: "text.secondary", textTransform: "uppercase" }}
                >
                  Allocated Budget Breakdown
                </Typography>
              </Box>

              <EventBudget
                editable={true}
                rows={allocatedBudgetRows}
                setRows={setAllocatedBudgetRows}
                showAllocated={true}
                showTotal={true}
              />
            </Grid>
          </Grid>
        </Grid>
        <Grid
          container
          spacing={3}
          sx={{
            alignItems: "flex-start",
          }}
          size={{
            xs: "grow",
            md: "grow",
          }}
        >
          <Grid container spacing={3}>
            <Grid
              container
              size={12}
              sx={{ display: "flex", justifyContent: "space-between" }}
            >
              <Typography
                variant="subtitle2"
                gutterBottom
                sx={{
                  textTransform: "uppercase",
                  color: "text.secondary",
                  mb: 2,
                }}
              >
                Attendance
              </Typography>
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <TextField
                label="Expected Participation"
                value={defaultValues?.population}
                disabled
                fullWidth
              />
            </Grid>
            <Grid
              sx={{
                mt: { xs: 2, md: 0 },
                mb: 3,
              }}
              size={{ xs: 12, md: 6 }}
            >
              <Controller
                name="actualAttendance"
                control={control}
                rules={{ required: "Actual Attendance is required!" }}
                defaultValue={defaultReportValues?.attendance}
                render={({ field, fieldState: { error, invalid } }) => (
                  <TextField
                    {...field}
                    label="Actual Attendance*"
                    type="number"
                    fullWidth
                    error={invalid}
                    helperText={error?.message}
                    autoComplete="off"
                  />
                )}
              />
            </Grid>
            {defaultValues?.externalPopulation ? (
              <>
                <Grid size={{ xs: 12, md: 6 }}>
                  <TextField
                    label="Expected External Participation"
                    value={defaultValues?.population}
                    disabled
                    fullWidth
                  />
                </Grid>
                <Grid
                  sx={{
                    mt: { xs: 2, md: 0 },
                    mb: 3,
                  }}
                  size={{ xs: 12, md: 6 }}
                >
                  <Controller
                    name="actualExternalAttendance"
                    control={control}
                    rules={{
                      required: "Actual External Attendance is required!",
                    }}
                    defaultValue={defaultReportValues?.externalAttendance}
                    render={({ field, fieldState: { error, invalid } }) => (
                      <TextField
                        {...field}
                        label="Actual External Attendance*"
                        type="number"
                        fullWidth
                        error={invalid}
                        helperText={error?.message}
                        autoComplete="off"
                      />
                    )}
                  />
                </Grid>
              </>
            ) : null}

            <Grid
              sx={{
                mt: 2,
              }}
              size={12}
            >
              <Controller
                name="prizes"
                control={control}
                defaultValue={[]}
                render={({ field, fieldState: { error, invalid } }) => (
                  <FormControl fullWidth error={invalid}>
                    <InputLabel>Prizes (if any)</InputLabel>
                    <Select
                      multiple
                      label="Prizes (if any)"
                      renderValue={(selected) => (
                        <Box
                          sx={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: 0.5,
                          }}
                        >
                          {selected.map((value) => (
                            <Chip
                              key={value}
                              label={value?.replace(/_/g, " ").toUpperCase()}
                            />
                          ))}
                        </Box>
                      )}
                      {...field}
                    >
                      {Object.values(PrizesType).map((prize) => (
                        <MenuItem key={prize} value={prize}>
                          {prize.replace(/_/g, " ").toUpperCase()}
                        </MenuItem>
                      ))}
                    </Select>
                    <FormHelperText>{error?.message}</FormHelperText>
                  </FormControl>
                )}
              />
            </Grid>
            {prizesInput?.length != 0 && (
              <>
                <Grid
                  sx={{
                    mt: 2,
                  }}
                  size={12}
                >
                  <Controller
                    name="prizesBreakdown"
                    control={control}
                    render={({ field, fieldState: { error, invalid } }) => (
                      <TextField
                        {...field}
                        label="Prizes breakdown (if any)"
                        multiline
                        rows={3}
                        fullWidth
                        autoComplete="off"
                        error={invalid}
                        helperText={error?.message}
                        variant="outlined"
                      />
                    )}
                  />
                </Grid>
                <Grid
                  sx={{
                    mt: 2,
                  }}
                  size={12}
                >
                  <Controller
                    name="winnersDetails"
                    control={control}
                    defaultValue={defaultReportValues?.winners}
                    render={({ field, fieldState: { error, invalid } }) => (
                      <TextField
                        {...field}
                        label="Winners details (if any)"
                        autoComplete="off"
                        error={invalid}
                        helperText={error?.message}
                        variant="outlined"
                        rows={4}
                        fullWidth
                        multiline
                        disabled={false}
                      />
                    )}
                  />
                </Grid>
              </>
            )}
            <Grid
              sx={{
                mt: 2,
              }}
              size={12}
            >
              <Controller
                name="feedback"
                control={control}
                defaultValue={defaultReportValues?.feedbackCc}
                render={({ field, fieldState: { error, invalid } }) => (
                  <TextField
                    {...field}
                    label="Feedback for CC/College (if any)"
                    autoComplete="off"
                    error={invalid}
                    helperText={error?.message}
                    variant="outlined"
                    rows={4}
                    fullWidth
                    multiline
                    disabled={false}
                  />
                )}
              />
            </Grid>

            <Grid
              sx={{
                mt: 2,
              }}
              size={12}
            >
              <SubmittedBy
                control={control}
                cid={user?.role === "club" ? user?.uid : defaultValues?.clubid}
                hasPhone={hasPhone}
                setHasPhone={setHasPhone}
              />
            </Grid>
            <Grid
              container
              direction="row"
              spacing={1}
              sx={{
                pt: 3,
              }}
              size={12}
            >
              <Grid size={6}>
                <Button
                  size="large"
                  variant="outlined"
                  color="primary"
                  fullWidth
                  disabled={loading}
                  onClick={() => setCancelDialog(true)}
                >
                  Cancel
                </Button>

                <ConfirmDialog
                  open={cancelDialog}
                  title="Confirm cancellation"
                  description="Are you sure you want to cancel? Any unsaved changes will be lost."
                  onConfirm={() => router.back()}
                  onClose={() => setCancelDialog(false)}
                  confirmProps={{ color: "primary" }}
                  confirmText="Yes, discard my changes"
                />
              </Grid>
              <Grid size={6}>
                <Button
                  loading={loading}
                  size="large"
                  variant="contained"
                  color="primary"
                  fullWidth
                  onClick={() => handleSubmit((data) => onSubmit(data))()}
                >
                  Save & Submit
                </Button>
              </Grid>
            </Grid>
          </Grid>
        </Grid>
      </Grid>
    </form>
  );
}

function SubmittedBy({
  control,
  cid,
  hasPhone,
  setHasPhone,
  disabled = false,
}) {
  const { triggerToast } = useToast();
  const submittedBy = useWatch({
    control,
    name: "submittedBy",
  });

  // fetch list of current members
  const [members, setMembers] = useState([]);
  useEffect(() => {
    (async () => {
      let res = await currentMembersAction({ cid });
      if (!res.ok) {
        triggerToast({
          title: "Unable to fetch members",
          messages: res.error.messages,
          severity: "error",
        });
      } else {
        setMembers(res.data);
      }
    })();
  }, [cid]);

  // fetch phone number of selected member
  useEffect(() => {
    if (submittedBy) {
      (async () => {
        let res = await getFullUser(submittedBy);
        if (!res.ok) {
          triggerToast({
            title: "Unable to fetch phone number",
            messages: res.error.messages,
            severity: "error",
          });
        } else {
          if (res.data?.phone) setHasPhone(true);
          else setHasPhone(false);
        }
      })();
    }
  }, [submittedBy]);

  return (
    <>
      <Controller
        name="submittedBy"
        disabled={disabled}
        control={control}
        rules={{ required: "Select a member!" }}
        render={({ field, fieldState: { error, invalid } }) => (
          <FormControl fullWidth error={invalid}>
            <InputLabel id="submittedBy">Submitted By *</InputLabel>
            {members.length === 0 ? (
              <Box
                sx={{
                  py: 25,
                  width: "100%",
                  display: "flex",
                  justifyContent: "center",
                }}
              >
                <Fade in>
                  <CircularProgress color="primary" />
                </Fade>
              </Box>
            ) : (
              <Select
                labelId="submittedBy"
                label="Submitted By *"
                fullWidth
                {...field}
                MenuProps={{
                  style: { maxHeight: 400 },
                }}
              >
                {members?.slice()?.map((member) => (
                  <MenuItem key={member._id} value={member.uid} component="div">
                    <MemberListItem uid={member.uid} />
                  </MenuItem>
                ))}
              </Select>
            )}
            <FormHelperText>{error?.message}</FormHelperText>
          </FormControl>
        )}
      />
      {disabled || members.length === 0 || !submittedBy || hasPhone ? null : (
        <Box
          sx={{
            mt: 2,
          }}
        >
          <Controller
            name="submittedBy_phone"
            defaultValue={""}
            control={control}
            rules={{
              validate: {
                checkPhoneNumber: (value) => {
                  if (!value || value === "") return true;
                  try {
                    const phoneNumber = parsePhoneNumberWithError(value, {
                      defaultCountry: "IN",
                    });
                    return (
                      isValidPhoneNumber(value, "IN") || "Invalid Phone Number!"
                    );
                  } catch (error) {
                    return error.message;
                  }
                },
              },
              required: "submitting Member Phone number is required!",
            }}
            render={({ field, fieldState: { error, invalid } }) => (
              <TextField
                {...field}
                error={invalid}
                helperText={error?.message}
                label="Phone Number"
                variant="outlined"
                fullWidth
              />
            )}
          />
        </Box>
      )}
    </>
  );
}
